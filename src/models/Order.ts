export interface IRefund {
  id: string;
  orderId: string;
  userId?: string | null;
  razorpayRefundId?: string | null;
  razorpayPaymentId?: string | null;
  amount: number;
  currency: string;
  speedRequested: "normal" | "optimum" | string;
  speedProcessed?: "normal" | "instant" | string | null;
  status: "requested" | "pending" | "processed" | "failed" | "rejected" | string;
  reason: string;
  adminNote?: string | null;
  rrn?: string | null;
  requestedBy: "customer" | "admin" | string;
  processedAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IOrder {
  id: string;
  _id?: string;
  invoiceNumber: string;
  userId?: string | null;
  user: {
    userId: string;
    name: string;
    email: string;
  };
  productId?: string | null;
  product: {
    productId: string;
    title: string;
    price: number;
    badge?: string;
  };
  amount: number;
  refundedAmount?: number;
  currency: string;
  status:
    | "pending"
    | "processing"
    | "paid"
    | "partially_refunded"
    | "refunded"
    | "failed"
    | "cancelled"
    | string;
  paymentGateway: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
  paymentDetails?: {
    paidAt?: Date | string;
    failedAt?: Date | string;
    paymentMethod?: string;
    method?: string;
    bank?: string;
    vpa?: string;
    wallet?: string;
    cardBrand?: string;
    cardLast4?: string;
    cardType?: string;
    cardIssuer?: string;
    contact?: string;
    email?: string;
    rrn?: string;
    bankTransactionId?: string;
    upiTransactionId?: string;
    authCode?: string;
    gatewayFee?: number;
    gatewayTax?: number;
    errorCode?: string;
    errorDescription?: string;
    errorReason?: string;
    errorSource?: string;
    errorStep?: string;
    verifiedVia?: string;
    rawPayload?: unknown;
  } | null;
  receipt?: {
    receiptNumber: string;
    issuedAt: Date | string;
    subtotal: number;
    vatAmount: number;
    totalAmount: number;
    currency: string;
  } | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}
