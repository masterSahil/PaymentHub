import crypto from "crypto";
import Razorpay from "razorpay";

/**
 * ==============================================================================
 * Razorpay Server-Side SDK Service (Production-Grade)
 * ==============================================================================
 * Runs ONLY on the Next.js backend (never expose secrets to browser).
 */

export interface CreateRazorpayOrderParams {
  amountInInr: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface VerifyPaymentSignatureParams {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface CreateRazorpayRefundParams {
  paymentId: string;
  amountInInr: number;
  speed?: "normal" | "optimum";
  receipt?: string;
  notes?: Record<string, string>;
}

export interface RazorpayAcquirerData {
  rrn?: string | null;
  arn?: string | null;
  utr?: string | null;
  bank_transaction_id?: string | null;
  upi_transaction_id?: string | null;
  auth_code?: string | null;
  [key: string]: unknown;
}

export interface RazorpayPaymentEntity {
  id?: string;
  order_id?: string;
  status?: string;
  method?: string;
  bank?: string | null;
  vpa?: string | null;
  wallet?: string | null;
  card?: {
    network?: string;
    last4?: string;
    type?: string;
    issuer?: string;
  } | null;
  contact?: string | number | null;
  email?: string | null;
  acquirer_data?: RazorpayAcquirerData | null;
  fee?: number | null;
  tax?: number | null;
  created_at?: number;
  error_code?: string | null;
  error_description?: string | null;
  error_reason?: string | null;
  error_source?: string | null;
  error_step?: string | null;
  notes?: Record<string, unknown> | null;
}

export interface RazorpayRefundEntity {
  id?: string;
  payment_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  speed_requested?: string | null;
  speed_processed?: string | null;
  acquirer_data?: RazorpayAcquirerData | null;
  notes?: Record<string, unknown> | null;
}

export function extractAcquirerRrn(
  acquirerData?: RazorpayAcquirerData | null
): string | null {
  if (!acquirerData) return null;
  const raw = acquirerData.rrn || acquirerData.arn || acquirerData.utr;
  return raw ? String(raw) : null;
}

export function mapRazorpayRefundStatus(
  status?: string | null
): "processed" | "failed" | "pending" {
  if (status === "processed") return "processed";
  if (status === "failed") return "failed";
  return "pending";
}

export interface RazorpayPaymentDetailsPayload {
  paidAt: string;
  failedAt?: string;
  paymentMethod: string;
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
  verifiedVia: string;
}

function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

  if (!keyId || !keySecret) {
    throw new Error(
      "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in .env before calling Razorpay."
    );
  }

  return { keyId, keySecret };
}

function timingSafeHexCompare(providedHex: string, expectedHex: string): boolean {
  const cleanProvided = providedHex.trim();
  if (!/^[a-fA-F0-9]+$/.test(cleanProvided)) {
    return false;
  }

  const providedBuffer = Buffer.from(cleanProvided, "hex");
  const expectedBuffer = Buffer.from(expectedHex, "hex");

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

/**
 * Creates an authenticated Razorpay SDK instance using server credentials.
 */
export function getRazorpayClient(): Razorpay {
  const { keyId, keySecret } = getRazorpayCredentials();
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

/**
 * Converts INR rupees into paise (smallest unit) and creates a Razorpay Order.
 * Razorpay requires integer paise (e.g., ₹499.50 -> 49950 paise).
 */
export async function createRazorpayOrder(params: CreateRazorpayOrderParams) {
  const razorpay = getRazorpayClient();

  const amountInPaise = Math.round(params.amountInInr * 100);
  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    throw new Error("Order amount must be at least ₹1.00 (100 paise) for Razorpay.");
  }

  // Razorpay enforces max 40 characters for the receipt field
  const safeReceipt = params.receipt.slice(0, 40);

  const order = await razorpay.orders.create({
    amount: amountInPaise,
    currency: params.currency || "INR",
    receipt: safeReceipt,
    notes: params.notes || {},
  });

  return order;
}

/**
 * Fetches authoritative payment details from Razorpay API (method, card/UPI info).
 */
export async function fetchRazorpayPayment(paymentId: string) {
  const razorpay = getRazorpayClient();
  return razorpay.payments.fetch(paymentId);
}

/**
 * Fetches all payment attempts linked to a Razorpay Order ID.
 */
export async function fetchRazorpayOrderPayments(razorpayOrderId: string) {
  const razorpay = getRazorpayClient();
  return razorpay.orders.fetchPayments(razorpayOrderId);
}

/**
 * Verifies the checkout callback signature returned by Razorpay modal:
 * HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
export function verifyRazorpayPaymentSignature(params: VerifyPaymentSignatureParams): boolean {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = params;
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }

  const { keySecret } = getRazorpayCredentials();
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;

  const expectedHex = crypto
    .createHmac("sha256", keySecret)
    .update(payload, "utf8")
    .digest("hex");

  return timingSafeHexCompare(razorpaySignature, expectedHex);
}

/**
 * Verifies incoming asynchronous Webhook signature (X-Razorpay-Signature):
 * HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string
): boolean {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret || !signatureHeader) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  return timingSafeHexCompare(signatureHeader, expectedHex);
}

/**
 * Extracts normalized, receipt-ready payment metadata from a Razorpay payment entity.
 */
export function buildRazorpayPaymentDetails(
  rzpPayment: RazorpayPaymentEntity | null | undefined,
  verifiedVia: string
): RazorpayPaymentDetailsPayload {
  const method = rzpPayment?.method ? String(rzpPayment.method).toLowerCase() : undefined;
  const acquirer = rzpPayment?.acquirer_data || {};

  return {
    paidAt:
      typeof rzpPayment?.created_at === "number"
        ? new Date(rzpPayment.created_at * 1000).toISOString()
        : new Date().toISOString(),
    paymentMethod: method ? `Razorpay • ${method.toUpperCase()}` : "Razorpay",
    method,
    bank: rzpPayment?.bank || undefined,
    vpa: rzpPayment?.vpa || undefined,
    wallet: rzpPayment?.wallet || undefined,
    cardBrand: rzpPayment?.card?.network || undefined,
    cardLast4: rzpPayment?.card?.last4 || undefined,
    cardType: rzpPayment?.card?.type || undefined,
    cardIssuer: rzpPayment?.card?.issuer || undefined,
    contact: rzpPayment?.contact ? String(rzpPayment.contact) : undefined,
    email: rzpPayment?.email || undefined,
    rrn: acquirer?.rrn || undefined,
    bankTransactionId: acquirer?.bank_transaction_id || undefined,
    upiTransactionId: acquirer?.upi_transaction_id || undefined,
    authCode: acquirer?.auth_code || undefined,
    gatewayFee:
      typeof rzpPayment?.fee === "number"
        ? Number((rzpPayment.fee / 100).toFixed(2))
        : undefined,
    gatewayTax:
      typeof rzpPayment?.tax === "number"
        ? Number((rzpPayment.tax / 100).toFixed(2))
        : undefined,
    verifiedVia,
  };
}

/**
 * Extracts normalized failure metadata from a Razorpay failed payment entity.
 */
export function buildRazorpayFailureDetails(
  rzpPayment: RazorpayPaymentEntity | null | undefined,
  fallbackError: {
    code?: string;
    description?: string;
    reason?: string;
    source?: string;
    step?: string;
  },
  verifiedVia: string
): RazorpayPaymentDetailsPayload {
  const base = buildRazorpayPaymentDetails(rzpPayment, verifiedVia);

  return {
    ...base,
    failedAt: new Date().toISOString(),
    errorCode: rzpPayment?.error_code || fallbackError.code || undefined,
    errorDescription:
      rzpPayment?.error_description ||
      fallbackError.description ||
      "Payment failed at gateway.",
    errorReason: rzpPayment?.error_reason || fallbackError.reason || undefined,
    errorSource: rzpPayment?.error_source || fallbackError.source || undefined,
    errorStep: rzpPayment?.error_step || fallbackError.step || undefined,
  };
}

/**
 * Initiates a Full or Partial Refund via Razorpay Payments API.
 * Amount must be passed in INR rupees; converted safely to integer paise.
 */
export async function createRazorpayRefund(params: CreateRazorpayRefundParams) {
  const razorpay = getRazorpayClient();

  const amountInPaise = Math.round(params.amountInInr * 100);
  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    throw new Error("Refund amount must be at least ₹1.00 (100 paise).");
  }

  const refundPayload: {
    amount: number;
    speed: "normal" | "optimum";
    notes: Record<string, string>;
    receipt?: string;
  } = {
    amount: amountInPaise,
    speed: params.speed || "normal",
    notes: params.notes || {},
  };

  if (params.receipt) {
    refundPayload.receipt = params.receipt.slice(0, 40);
  }

  return razorpay.payments.refund(params.paymentId, refundPayload);
}

/**
 * Fetches latest status and bank RRN/ARN tracking info for a Razorpay refund.
 */
export async function fetchRazorpayRefund(refundId: string) {
  const razorpay = getRazorpayClient();
  return razorpay.refunds.fetch(refundId);
}

/**
 * Extracts a clean, user-safe message and HTTP status code from Razorpay SDK errors
 * (which typically reject with `{ statusCode, error: { code, description } }` rather than Error.message).
 */
export function extractRazorpayError(
  err: unknown,
  fallbackMessage = "Payment gateway request failed."
): { message: string; statusCode: number; code?: string } {
  if (!err || typeof err !== "object") {
    return { message: fallbackMessage, statusCode: 502 };
  }

  const record = err as {
    statusCode?: unknown;
    message?: unknown;
    error?: {
      code?: unknown;
      description?: unknown;
      reason?: unknown;
    };
  };

  const rawStatus =
    typeof record.statusCode === "number" && Number.isFinite(record.statusCode)
      ? record.statusCode
      : undefined;

  const gatewayDescription =
    typeof record.error?.description === "string" && record.error.description.trim()
      ? record.error.description.trim()
      : undefined;

  const gatewayCode =
    typeof record.error?.code === "string" && record.error.code.trim()
      ? record.error.code.trim()
      : undefined;

  const errorMessage =
    typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : undefined;

  const message = gatewayDescription || errorMessage || fallbackMessage;

  // Map upstream 4xx to client-actionable status (400/404/409/422), upstream 5xx to 502 Bad Gateway
  let statusCode = 502;
  if (rawStatus !== undefined) {
    if (rawStatus >= 400 && rawStatus < 500) {
      statusCode = rawStatus;
    } else if (rawStatus >= 500) {
      statusCode = 502;
    }
  } else if (errorMessage && !gatewayDescription) {
    statusCode = 500;
  }

  return { message, statusCode, code: gatewayCode };
}

