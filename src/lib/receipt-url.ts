/**
 * Returns the canonical URL for viewing/downloading an order's PDF receipt in a new tab.
 * Safe for both Client Components and Server Components.
 */
export function getReceiptPdfUrl(orderId: string, download = false): string {
  const base = `/api/orders/${encodeURIComponent(orderId)}/receipt/pdf`;
  return download ? `${base}?download=1` : base;
}

