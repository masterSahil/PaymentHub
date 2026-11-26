import { NextRequest, NextResponse } from "next/server";
import type { Product } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { generateInvoiceNumber, getErrorMessage } from "@/lib/utils";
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
    // 1. Authenticate user
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required to initiate checkout. Please log in." },
        { status: 401 }
      );
    }

    // 2. Validate requested cart items
    const body = await req.json();
    const rawItems: unknown[] = Array.isArray(body?.items) ? body.items : [];
    const requestedLines: CartLineInput[] = rawItems
      .filter((item): item is { id: string; quantity: unknown } => {
        if (!item || typeof item !== "object") return false;
        const rec = item as { id?: unknown; quantity?: unknown };
        return typeof rec.id === "string" && Number(rec.quantity) > 0;
      })
      .map((item) => ({
        id: item.id,
        quantity: Math.floor(Number(item.quantity)),
      }));

    if (requestedLines.length === 0) {
      return NextResponse.json(
        { error: "Your cart is empty or contains invalid items." },
        { status: 400 }
      );
    }

    // 3. Fetch authoritative product prices & stock from PostgreSQL
    const productIds = Array.from(new Set(requestedLines.map((l) => l.id)));
    const dbProducts: Product[] = await prisma.product.findMany({
      where: { id: { in: productIds } },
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
        userId: session.userId,
        user: {
          userId: session.userId,
          name: session.name,
          email: session.email,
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
        userId: session.userId,
      },
    });

    // 7. Save Razorpay Order ID on our Order record
    await prisma.order.update({
      where: { id: newOrder.id },
      data: { razorpayOrderId: rzpOrder.id },
    });

    // 8. Return data needed by frontend to open Razorpay Checkout popup
    return NextResponse.json({
      success: true,
      orderId: newOrder.id,
      invoiceNumber: newOrder.invoiceNumber,
      razorpayOrderId: rzpOrder.id,
      amountInPaise: rzpOrder.amount,
      amount: totalAmount,
      currency: rzpOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || "",
      customer: {
        name: session.name,
        email: session.email,
      },
    });
  } catch (error: unknown) {
    console.error("[Razorpay Create Order Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to initiate Razorpay checkout.") },
      { status: 500 }
    );
  }
}
