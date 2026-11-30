import { NextRequest, NextResponse } from "next/server";
import type { Product } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  clearAuthCookie,
  getGuestOrderIds,
  resolveAuthSession,
  setGuestOrderCookie,
} from "@/lib/auth";
import { recordActivity, toAuditActor } from "@/lib/activity";
import {
  ACCOUNT_DEACTIVATED_CODE,
  ACCOUNT_DEACTIVATED_MESSAGE,
} from "@/lib/constants";
import { PERMISSIONS } from "@/lib/permissions";
import {
  generateInvoiceNumber,
  getErrorMessage,
  isValidEmail,
} from "@/lib/utils";
import { createRazorpayOrder } from "@/lib/razorpay";

/**
 * ==============================================================================
 * RAZORPAY CHECKOUT ORDER API ROUTE (POST /api/checkout/create-session)
 * ==============================================================================
 * Accepts cart items ({ items }), fetches authoritative prices from PostgreSQL,
 * creates a pending Order + matching Razorpay Order, and returns checkout params.
 */

interface CartLineInput {
  id: string;
  quantity: number;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 1. Resolve authenticated session or validate guest checkout details
    const authResolution = await resolveAuthSession();
    if (authResolution.status === "deactivated") {
      const response = NextResponse.json(
        {
          error: ACCOUNT_DEACTIVATED_MESSAGE,
          code: ACCOUNT_DEACTIVATED_CODE,
        },
        { status: 403 }
      );
      clearAuthCookie(response);
      return response;
    }

    const session =
      authResolution.status === "authenticated" ? authResolution.user : null;

    let customerName = session?.name ?? "";
    let customerEmail = session?.email ?? "";
    let customerPhone = "";
    const isGuestCheckout = !session;

    if (isGuestCheckout) {
      const rawGuest =
        body?.guest && typeof body.guest === "object"
          ? (body.guest as { name?: unknown; email?: unknown; phone?: unknown })
          : null;
      customerName =
        typeof rawGuest?.name === "string" ? rawGuest.name.trim() : "";
      customerEmail =
        typeof rawGuest?.email === "string"
          ? rawGuest.email.toLowerCase().trim()
          : "";
      customerPhone =
        typeof rawGuest?.phone === "string" ? rawGuest.phone.trim() : "";

      if (
        customerName.length < 2 ||
        !isValidEmail(customerEmail)
      ) {
        return NextResponse.json(
          {
            error:
              "Please enter your full name and a valid email address for guest checkout, or sign in to continue.",
            code: "GUEST_INFO_REQUIRED",
          },
          { status: 400 }
        );
      }

      const existingAccount = await prisma.user.findFirst({
        where: { email: customerEmail, deletedAt: null },
        select: { isActive: true },
      });
      if (existingAccount && !existingAccount.isActive) {
        return NextResponse.json(
          {
            error: ACCOUNT_DEACTIVATED_MESSAGE,
            code: ACCOUNT_DEACTIVATED_CODE,
          },
          { status: 403 }
        );
      }
    }

    // 2. Validate and deduplicate requested cart items
    const rawItems: unknown[] = Array.isArray(body?.items) ? body.items : [];
    const quantityByProductId = new Map<string, number>();
    for (const item of rawItems) {
      if (!item || typeof item !== "object") continue;
      const rec = item as { id?: unknown; quantity?: unknown };
      if (typeof rec.id !== "string" || !rec.id.trim()) continue;
      const qty = Math.floor(Number(rec.quantity));
      if (!Number.isFinite(qty) || qty < 1) continue;
      const id = rec.id.trim();
      quantityByProductId.set(id, (quantityByProductId.get(id) ?? 0) + qty);
    }

    const requestedLines: CartLineInput[] = Array.from(
      quantityByProductId.entries()
    ).map(([id, quantity]) => ({ id, quantity }));

    if (requestedLines.length === 0) {
      return NextResponse.json(
        { error: "Your cart is empty or contains invalid items." },
        { status: 400 }
      );
    }

    // 3. Fetch authoritative product prices & stock from PostgreSQL
    const productIds = Array.from(new Set(requestedLines.map((l) => l.id)));
    const dbProducts: Product[] = await prisma.product.findMany({
      where: { id: { in: productIds }, deletedAt: null },
    });

    const productMap = new Map<string, Product>(
      dbProducts.map((p) => [p.id, p])
    );
    const lineItems: Array<{
      id: string;
      title: string;
      price: number;
      quantity: number;
    }> = [];

    let subtotal = 0;

    for (const line of requestedLines) {
      const product = productMap.get(line.id);
      if (!product) {
        return NextResponse.json(
          { error: `Product not found: ${line.id}` },
          { status: 404 }
        );
      }
      if (!product.inStock) {
        return NextResponse.json(
          { error: `${product.title} is currently out of stock.` },
          { status: 400 }
        );
      }

      subtotal += product.price * line.quantity;
      lineItems.push({
        id: product.id,
        title: product.title,
        price: product.price,
        quantity: line.quantity,
      });
    }

    // 4. Calculate official 18% GST financial breakdown on the server
    subtotal = Number(subtotal.toFixed(2));
    const gstAmount = Number((subtotal * 0.18).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));
    const invoiceNumber = generateInvoiceNumber();

    // 5. Create local "pending" Order in PostgreSQL first
    const primaryProduct = lineItems[0];
    const orderTitle =
      lineItems.length === 1
        ? primaryProduct.title
        : `${primaryProduct.title} + ${lineItems.length - 1} more`;

    const newOrder = await prisma.order.create({
      data: {
        invoiceNumber,
        userId: session ? session.userId : null,
        user: {
          ...(session ? { userId: session.userId } : { isGuest: true }),
          name: customerName,
          email: customerEmail,
          ...(customerPhone ? { phone: customerPhone } : {}),
        },
        productId: primaryProduct.id,
        product: {
          productId: primaryProduct.id,
          title: orderTitle,
          price: subtotal,
          items: lineItems,
        },
        amount: totalAmount,
        currency: "INR",
        status: "pending",
        paymentGateway: "razorpay",
        receipt: {
          receiptNumber: `REC-${invoiceNumber}`,
          issuedAt: new Date().toISOString(),
          subtotal,
          vatAmount: gstAmount,
          totalAmount,
          currency: "INR",
        },
      },
    });

    // 6. Create matching Razorpay Order on Razorpay servers
    const rzpOrder = await createRazorpayOrder({
      amountInInr: totalAmount,
      currency: "INR",
      receipt: invoiceNumber,
      notes: {
        internalOrderId: newOrder.id,
        invoiceNumber,
        userId: session ? session.userId : "guest",
        ...(isGuestCheckout ? { guestEmail: customerEmail } : {}),
      },
    });

    // 7. Save Razorpay Order ID on our Order record
    await prisma.order.update({
      where: { id: newOrder.id },
      data: { razorpayOrderId: rzpOrder.id },
    });

    await recordActivity({
      req,
      actor: session
        ? toAuditActor(session)
        : { name: customerName, email: customerEmail, role: "guest" },
      action: "order.created",
      category: "order",
      entityType: "Order",
      entityId: newOrder.id,
      entityLabel: newOrder.invoiceNumber,
      summary: `${customerName}${isGuestCheckout ? " (Guest)" : ""} initiated order ${newOrder.invoiceNumber} (${orderTitle}) for ₹${totalAmount.toFixed(2)}.`,
      metadata: {
        invoiceNumber: newOrder.invoiceNumber,
        amount: totalAmount,
        razorpayOrderId: rzpOrder.id,
        itemCount: lineItems.length,
        isGuest: isGuestCheckout,
      },
      notification: {
        type: "info",
        title: isGuestCheckout
          ? "New Guest Order Initiated"
          : "New Order Initiated",
        message: `${customerName}${isGuestCheckout ? " (Guest)" : ""} started checkout ${newOrder.invoiceNumber} for ₹${totalAmount.toFixed(2)}.`,
        href: `/admin/orders?open=${encodeURIComponent(newOrder.id)}`,
        requiredPermission: PERMISSIONS.ORDERS_READ,
      },
    });

    // 8. Return data needed by frontend to open Razorpay Checkout popup
    const response = NextResponse.json({
      success: true,
      isGuest: isGuestCheckout,
      orderId: newOrder.id,
      invoiceNumber: newOrder.invoiceNumber,
      razorpayOrderId: rzpOrder.id,
      amountInPaise: rzpOrder.amount,
      amount: totalAmount,
      currency: rzpOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || "",
      customer: {
        name: customerName,
        email: customerEmail,
        ...(customerPhone ? { contact: customerPhone } : {}),
      },
    });

    if (isGuestCheckout) {
      const existingGuestIds = await getGuestOrderIds();
      setGuestOrderCookie(response, newOrder.id, existingGuestIds);
    }

    return response;
  } catch (error: unknown) {
    console.error("[Razorpay Create Order Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to initiate Razorpay checkout.") },
      { status: 500 }
    );
  }
}
