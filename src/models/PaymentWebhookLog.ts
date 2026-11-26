export interface IPaymentWebhookLog {
  id: string;
  _id?: string;
  event: string;
  orderId?: string | null;
  chargeId?: string | null;
  payload: Record<string, any>;
  headers?: Record<string, any> | null;
  status: "processed" | "ignored" | "failed" | string;
  createdAt: Date | string;
}
