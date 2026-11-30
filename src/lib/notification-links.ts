export interface NotificationLinkTarget {
  href?: string | null;
  category?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: unknown;
  createdAt?: string | Date | null;
}

function getMetadataRecord(metadata: unknown): Record<string, unknown> {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    return metadata as Record<string, unknown>;
  }
  return {};
}

function getMetadataString(
  meta: Record<string, unknown>,
  key: string
): string | null {
  const val = meta[key];
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

/**
 * Resolves an admin notification's target URL so clicking it opens the
 * specific related drawer or highlighted resource (works for both new
 * notifications and legacy rows that only stored base page paths).
 */
export function resolveAdminNotificationHref(
  item: NotificationLinkTarget
): string | null {
  const rawHref = item.href?.trim() || null;
  if (rawHref && rawHref.includes("?")) {
    return rawHref;
  }

  const basePath = rawHref ? rawHref.split("?")[0] : "";
  const meta = getMetadataRecord(item.metadata);
  const metaOrderId = getMetadataString(meta, "orderId");
  const metaRefundId = getMetadataString(meta, "refundId");
  const metaRzpRefundId = getMetadataString(meta, "razorpayRefundId");
  const entityType = item.entityType?.trim() || "";
  const entityId = item.entityId?.trim() || null;

  if (basePath === "/admin/orders" || (!basePath && entityType === "Order")) {
    const targetOrderId =
      entityType === "Order" ? entityId : metaOrderId || entityId;
    if (targetOrderId) {
      return `/admin/orders?open=${encodeURIComponent(targetOrderId)}`;
    }
    return "/admin/orders";
  }

  if (basePath === "/admin/refunds" || (!basePath && entityType === "Refund")) {
    if (entityType === "Refund" && entityId) {
      return `/admin/refunds?open=${encodeURIComponent(entityId)}`;
    }
    if (metaRefundId) {
      return `/admin/refunds?open=${encodeURIComponent(metaRefundId)}`;
    }
    if (metaRzpRefundId) {
      return `/admin/refunds?razorpayRefundId=${encodeURIComponent(metaRzpRefundId)}`;
    }
    if (metaOrderId || (entityType === "Order" && entityId)) {
      const oid = metaOrderId || entityId!;
      return `/admin/refunds?orderId=${encodeURIComponent(oid)}`;
    }
    return "/admin/refunds";
  }

  if (basePath === "/admin/products" || (!basePath && entityType === "Product")) {
    if (entityId) {
      return `/admin/products?open=${encodeURIComponent(entityId)}`;
    }
    return "/admin/products";
  }

  if (basePath === "/admin/users") {
    if (entityType === "User" && entityId) {
      return `/admin/users?open=${encodeURIComponent(entityId)}`;
    }
    return "/admin/users";
  }

  if (basePath === "/admin/team" || (!basePath && entityType === "Role")) {
    if (entityType === "Role" && entityId) {
      return `/admin/team?tab=roles&openRole=${encodeURIComponent(entityId)}`;
    }
    if (entityType === "User" && entityId) {
      return `/admin/team?tab=members&openMember=${encodeURIComponent(entityId)}`;
    }
    return "/admin/team";
  }

  if (basePath === "/admin/reconciliation") {
    if (entityType === "Order" && entityId) {
      return `/admin/reconciliation?openOrder=${encodeURIComponent(entityId)}`;
    }
    if (entityType === "Refund" && entityId) {
      return `/admin/reconciliation?openRefund=${encodeURIComponent(entityId)}`;
    }
    return "/admin/reconciliation";
  }

  if (basePath === "/admin/audit-logs") {
    if (entityId) {
      const params = new URLSearchParams({ openEntity: entityId });
      if (item.category) params.set("openCategory", item.category);
      if (item.createdAt) {
        const dt = new Date(item.createdAt);
        if (!Number.isNaN(dt.getTime())) {
          params.set("openAt", dt.toISOString());
        }
      }
      return `/admin/audit-logs?${params.toString()}`;
    }
    return "/admin/audit-logs";
  }

  return rawHref;
}

/**
 * Resolves a customer notification's target URL so clicking it opens the
 * corresponding order/refund receipt drawer or account page.
 */
export function resolveCustomerNotificationHref(
  item: NotificationLinkTarget
): string {
  const rawHref = item.href?.trim() || "";
  if (rawHref && (rawHref.includes("?") || rawHref.startsWith("/#"))) {
    return rawHref;
  }

  const basePath = rawHref ? rawHref.split("?")[0] : "";
  const meta = getMetadataRecord(item.metadata);
  const metaOrderId = getMetadataString(meta, "orderId");
  const entityType = item.entityType?.trim() || "";
  const entityId = item.entityId?.trim() || null;

  if (basePath === "/my-orders" || entityType === "Order" || entityType === "Refund") {
    const orderId =
      entityType === "Order" ? entityId : metaOrderId || entityId;
    if (orderId) {
      return `/my-orders?open=${encodeURIComponent(orderId)}`;
    }
    return "/my-orders";
  }

  if (basePath === "/profile" || item.category === "user") {
    return "/profile";
  }

  if (basePath === "/checkout") {
    return "/checkout";
  }

  return rawHref || "/my-orders";
}

