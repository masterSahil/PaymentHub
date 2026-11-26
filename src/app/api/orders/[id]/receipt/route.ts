import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

interface OrderUserJson {
  userId?: string;
  name?: string;
  email?: string;
}

interface PaymentDetailsJson {
  paidAt?: string;
  failedAt?: string;
  paymentMethod?: string;
  method?: string;
  bank?: string;
  vpa?: string;
  wallet?: string;
  cardBrand?: string;
  cardLast4?: string;
  cardType?: string;
  contact?: string;
  email?: string;
  rrn?: string;
  bankTransactionId?: string;
  upiTransactionId?: string;
  authCode?: string;
  errorCode?: string;
  errorDescription?: string;
  errorReason?: string;
  verifiedVia?: string;
}

interface OrderProductItemJson {
  title?: string;
  price?: number;
  quantity?: number;
}

interface OrderProductJson {
  title?: string;
  price?: number;
  badge?: string;
  items?: OrderProductItemJson[];
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getCurrentUser();

    // 1. Require authenticated session
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required to access this receipt." },
        { status: 401 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id },
      select: {
        id: true,
        invoiceNumber: true,
        amount: true,
        refundedAmount: true,
        currency: true,
        status: true,
        paymentGateway: true,
        razorpayOrderId: true,
        razorpayPaymentId: true,
        createdAt: true,
        userId: true,
        user: true,
        product: true,
        paymentDetails: true,
        receipt: true,
        refunds: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            razorpayRefundId: true,
            amount: true,
            currency: true,
            speedRequested: true,
            speedProcessed: true,
            status: true,
            reason: true,
            adminNote: true,
            rrn: true,
            requestedBy: true,
            processedAt: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    // 2. Enforce ownership: only the buyer or an admin can access the receipt
    const orderUser = order.user as OrderUserJson | null;
    const isOwner =
      order.userId === session.userId || orderUser?.userId === session.userId;
    const isAdmin = session.role === "admin";

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: "Unauthorized access to receipt." },
        { status: 403 }
      );
    }

    // 3. Project only safe client-facing receipt fields (strip internal IDs, signatures, and merchant fees)
    const rawDetails = order.paymentDetails as PaymentDetailsJson | null;
    const safePaymentDetails = rawDetails
      ? {
          paidAt: rawDetails.paidAt,
          failedAt: rawDetails.failedAt,
          paymentMethod: rawDetails.paymentMethod,
          method: rawDetails.method,
          bank: rawDetails.bank,
          vpa: rawDetails.vpa,
          wallet: rawDetails.wallet,
          cardBrand: rawDetails.cardBrand,
          cardLast4: rawDetails.cardLast4,
          cardType: rawDetails.cardType,
          contact: rawDetails.contact,
          email: rawDetails.email,
          rrn: rawDetails.rrn,
          bankTransactionId: rawDetails.bankTransactionId,
          upiTransactionId: rawDetails.upiTransactionId,
          authCode: rawDetails.authCode,
          errorCode: rawDetails.errorCode,
          errorDescription: rawDetails.errorDescription,
          errorReason: rawDetails.errorReason,
          verifiedVia: rawDetails.verifiedVia,
        }
      : undefined;

    const rawProduct = (order.product || {}) as OrderProductJson;
    const safeProduct = {
      title: rawProduct.title || "Tech Product Order",
      price: Number(rawProduct.price || 0),
      badge: rawProduct.badge,
      items: Array.isArray(rawProduct.items)
        ? rawProduct.items.map((item) => ({
            title: item.title || "Item",
            price: Number(item.price || 0),
            quantity: Number(item.quantity || 1),
          }))
        : undefined,
    };

    return NextResponse.json({
      success: true,
      order: {
        id: order.id,
        _id: order.id,
        invoiceNumber: order.invoiceNumber,
        amount: order.amount,
        refundedAmount: order.refundedAmount,
        currency: order.currency,
        status: order.status,
        paymentGateway: order.paymentGateway,
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: order.razorpayPaymentId,
        createdAt: order.createdAt,
        user: {
          name: orderUser?.name || "Customer",
          email: orderUser?.email || "",
        },
        product: safeProduct,
        paymentDetails: safePaymentDetails,
        receipt: order.receipt,
        refunds: order.refunds || [],
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch receipt.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
