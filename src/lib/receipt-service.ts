import { prisma } from "@/lib/prisma";
import { canAccessOrder, getCurrentUser } from "@/lib/auth";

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

export interface SafeReceiptOrder {
  id: string;
  _id: string;
  invoiceNumber: string;
  amount: number;
  refundedAmount: number;
  currency: string;
  status: string;
  paymentGateway: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  createdAt: Date;
  user: {
    name: string;
    email: string;
  };
  product: {
    title: string;
    price: number;
    badge?: string;
    items?: Array<{
      title: string;
      price: number;
      quantity: number;
    }>;
  };
  paymentDetails?: PaymentDetailsJson;
  receipt: {
    receiptNumber?: string;
    issuedAt?: string;
    subtotal?: number;
    vatAmount?: number;
    totalAmount?: number;
    currency?: string;
  } | null;
  refunds: Array<{
    id: string;
    razorpayRefundId: string | null;
    amount: number;
    currency: string;
    speedRequested: string;
    speedProcessed: string | null;
    status: string;
    reason: string;
    adminNote: string | null;
    rrn: string | null;
    requestedBy: string;
    processedAt: Date | null;
    createdAt: Date;
  }>;
}

/**
 * Fetches an order by ID, verifies ownership/admin/guest-cookie access,
 * and projects only safe client-facing receipt fields.
 */
export async function getAuthorizedReceiptOrder(
  orderId: string
): Promise<
  | { ok: true; order: SafeReceiptOrder }
  | { ok: false; status: number; error: string }
> {
  const trimmedId = orderId.trim();
  if (!trimmedId) {
    return { ok: false, status: 400, error: "Order ID is required." };
  }

  const session = await getCurrentUser();

  const order = await prisma.order.findUnique({
    where: { id: trimmedId },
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
    return { ok: false, status: 404, error: "Order not found." };
  }

  const allowed = await canAccessOrder(order, session);
  if (!allowed) {
    return {
      ok: false,
      status: session ? 403 : 401,
      error: session
        ? "Unauthorized access to receipt."
        : "Authentication required to access this receipt.",
    };
  }

  const orderUser = order.user as OrderUserJson | null;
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

  return {
    ok: true,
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
      receipt:
        order.receipt && typeof order.receipt === "object"
          ? (order.receipt as SafeReceiptOrder["receipt"])
          : null,
      refunds: order.refunds || [],
    },
  };
}

