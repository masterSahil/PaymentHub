export interface IPaymentWebhookLog {
  id: string;
  _id?: string;
  event: string;
  orderId?: string | null;
  chargeId?: string | null;
  payload: Record<string, unknown>;
  headers?: Record<string, unknown> | null;
  status: "processed" | "ignored" | "failed" | string;
  createdAt: Date | string;
}
