import { formatINR } from "@/lib/utils";

export interface AuditLogRow {
  id: string;
  actorId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  category: string;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  status: string;
  summary: string;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
}

export const AUDIT_CATEGORY_OPTIONS = [
  { value: "all", label: "All Categories" },
  { value: "auth", label: "Authentication" },
  { value: "user", label: "Users & Profiles" },
  { value: "product", label: "Products" },
  { value: "order", label: "Orders" },
  { value: "refund", label: "Refunds" },
  { value: "reconciliation", label: "Reconciliation" },
  { value: "team", label: "Team & Roles" },
];

export const AUDIT_STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "success", label: "Success" },
  { value: "warning", label: "Warning" },
  { value: "failure", label: "Failure" },
];

export const AUDIT_STATUS_BADGE_CLASS: Record<string, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  failure: "bg-rose-50 text-rose-700 border-rose-200",
};

export const AUDIT_CATEGORY_BADGE_CLASS: Record<string, string> = {
  auth: "bg-indigo-50 text-indigo-700 border-indigo-200",
  user: "bg-sky-50 text-sky-700 border-sky-200",
  product: "bg-violet-50 text-violet-700 border-violet-200",
  order: "bg-emerald-50 text-emerald-700 border-emerald-200",
  refund: "bg-amber-50 text-amber-700 border-amber-200",
  reconciliation: "bg-slate-100 text-slate-700 border-slate-200",
  team: "bg-blue-50 text-blue-700 border-blue-200",
  system: "bg-slate-100 text-slate-700 border-slate-200",
};

export const AUDIT_STATUS_DESCRIPTIONS: Record<string, string> = {
  success: "Completed successfully",
  warning: "Requires review or restricts access",
  failure: "Action failed or was declined",
};

const ACTION_INFO_MAP: Record<string, { title: string; subtitle: string }> = {
  "auth.login": {
    title: "Customer Signed In",
    subtitle: "Account authentication completed successfully.",
  },
  "auth.admin_login": {
    title: "Administrator Signed In",
    subtitle: "Admin dashboard session authenticated.",
  },
  "auth.login_failed": {
    title: "Failed Sign-In Attempt",
    subtitle: "Sign-in rejected due to invalid credentials.",
  },
  "auth.login_blocked": {
    title: "Blocked Sign-In Attempt",
    subtitle: "Sign-in prevented because the account is deactivated.",
  },
  "auth.logout": {
    title: "Signed Out",
    subtitle: "Active session ended by user.",
  },
  "auth.register_otp_sent": {
    title: "Registration OTP Sent",
    subtitle: "6-digit email verification code dispatched for signup.",
  },
  "auth.login_verification_required": {
    title: "Email Verification Required",
    subtitle: "Unverified account prompted for email OTP during sign-in.",
  },
  "auth.email_verified": {
    title: "Email Address Verified",
    subtitle: "Account email verified via 6-digit OTP.",
  },
  "user.registered": {
    title: "New Account Registered",
    subtitle: "A new customer profile was created.",
  },
  "user.activated": {
    title: "Customer Account Activated",
    subtitle: "Account access was restored by an administrator.",
  },
  "user.deactivated": {
    title: "Customer Account Deactivated",
    subtitle: "Account access was suspended by an administrator.",
  },
  "user.deleted": {
    title: "Customer Account Deleted",
    subtitle: "Customer permanently deleted their account.",
  },
  "profile.updated": {
    title: "Profile Details Updated",
    subtitle: "Account information or credentials were updated.",
  },
  "product.created": {
    title: "Product Added to Catalog",
    subtitle: "A new product listing was created.",
  },
  "product.bulk_created": {
    title: "Bulk Products Imported",
    subtitle: "Multiple products were added to the catalog.",
  },
  "product.updated": {
    title: "Product Updated",
    subtitle: "Existing product information was modified.",
  },
  "product.deleted": {
    title: "Product Deleted",
    subtitle: "A product listing was removed from the catalog.",
  },
  "product.bulk_deleted": {
    title: "Multiple Products Deleted",
    subtitle: "Selected product listings were removed in bulk.",
  },
  "order.created": {
    title: "New Order Initiated",
    subtitle: "Checkout order created and awaiting payment.",
  },
  "order.paid": {
    title: "Order Payment Confirmed",
    subtitle: "Payment completed and tax invoice generated.",
  },
  "order.failed": {
    title: "Order Payment Failed",
    subtitle: "Payment attempt could not be completed.",
  },
  "refund.requested": {
    title: "Refund Requested",
    subtitle: "Customer submitted a refund request for review.",
  },
  "refund.approved": {
    title: "Refund Approved",
    subtitle: "Administrator approved the refund request.",
  },
  "refund.rejected": {
    title: "Refund Rejected",
    subtitle: "Administrator declined the refund request.",
  },
  "refund.initiated": {
    title: "Refund Processed",
    subtitle: "Refund transaction initiated with the payment gateway.",
  },
  "reconciliation.single": {
    title: "Order Status Reconciled",
    subtitle: "Order synced directly with the payment gateway.",
  },
  "reconciliation.batch": {
    title: "Batch Payment Reconciliation",
    subtitle: "Pending orders and refunds synced with the gateway.",
  },
  "role.created": {
    title: "RBAC Role Created",
    subtitle: "A new admin role with granular module permissions was created.",
  },
  "role.updated": {
    title: "RBAC Role Updated",
    subtitle: "Role name, description, or permission set was updated.",
  },
  "role.deleted": {
    title: "RBAC Role Deleted",
    subtitle: "An unused admin role was removed.",
  },
  "team_member.created": {
    title: "Admin Team Member Created",
    subtitle: "A new admin team account was provisioned with an assigned role.",
  },
  "team_member.updated": {
    title: "Admin Team Member Updated",
    subtitle: "Team member details, status, or role assignment was changed.",
  },
  "team_member.deleted": {
    title: "Admin Team Member Removed",
    subtitle: "An admin team account was deleted.",
  },
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Super Administrator",
  staff: "Admin Team Member",
  customer: "Registered Customer",
  guest: "Guest Customer",
  system: "Automated System",
  webhook: "Payment Gateway Webhook",
};

const FIELD_LABELS: Record<string, string> = {
  name: "Full Name",
  title: "Product Name",
  description: "Description",
  price: "Unit Price",
  category: "Category",
  inStock: "Stock Status",
  isActive: "Account Status",
  image: "Product Image",
  images: "Product Images",
  badge: "Badge",
  features: "Key Features",
  passwordChanged: "Password",
  nameChanged: "Display Name",
};

const METADATA_LABELS: Record<string, string> = {
  amount: "Order Amount",
  price: "Price",
  isGuest: "Checkout Mode",
  itemCount: "Items Purchased",
  invoiceNumber: "Invoice Number",
  razorpayOrderId: "Gateway Order Reference",
  razorpayPaymentId: "Gateway Payment Reference",
  razorpayRefundId: "Gateway Refund Reference",
  paymentMethod: "Payment Method",
  refundStatus: "Refund Status",
  speed: "Refund Speed",
  speedRequested: "Requested Speed",
  reason: "Customer Reason",
  adminNote: "Administrator Note",
  title: "Product Name",
  category: "Category",
  inStock: "Availability",
  count: "Items Affected",
  deletedCount: "Items Removed",
  titles: "Affected Items",
  roleName: "Assigned Role",
  outcome: "Sync Result",
  ordersChecked: "Orders Checked",
  ordersUpdatedToPaid: "Orders Marked Paid",
  ordersUpdatedToFailed: "Orders Marked Failed",
  refundsSettled: "Refunds Settled",
  refundsFailed: "Refunds Failed",
  dashboardRefundsImported: "Gateway Refunds Imported",
  errorCode: "Gateway Error Code",
  errorDescription: "Failure Reason",
  event: "Webhook Event",
  nameChanged: "Name Updated",
  passwordChanged: "Password Updated",
  claimedGuestOrders: "Guest Orders Linked",
};

const IGNORED_METADATA_KEYS = new Set([
  "changes",
  "role",
  "orderId",
  "isActive",
]);

export function getAuditActionInfo(action: string): {
  title: string;
  subtitle: string;
} {
  const known = ACTION_INFO_MAP[action];
  if (known) return known;
  const cleaned = action
    .replace(/^webhook\./, "Webhook: ")
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    title: cleaned,
    subtitle: "System activity event recorded.",
  };
}

export function formatAuditRoleLabel(role?: string | null): string {
  if (!role) return "System";
  return (
    ROLE_LABELS[role.toLowerCase()] ||
    role.replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function formatAuditIpLabel(ip?: string | null): string {
  if (!ip) return "Internal Server";
  if (ip === "::1" || ip === "127.0.0.1" || ip === "::ffff:127.0.0.1") {
    return "Local Machine (Development)";
  }
  return ip;
}

export function formatAuditUserAgentSummary(ua?: string | null): string {
  if (!ua || ua === "internal") return "Server / Automated Process";
  const lower = ua.toLowerCase();
  let browser = "Web Browser";
  if (lower.includes("razorpay")) return "Razorpay Webhook Server";
  if (lower.includes("edg/")) browser = "Microsoft Edge";
  else if (lower.includes("opr/") || lower.includes("opera")) browser = "Opera";
  else if (lower.includes("chrome/") && !lower.includes("edg/")) browser = "Google Chrome";
  else if (lower.includes("firefox/")) browser = "Mozilla Firefox";
  else if (lower.includes("safari/") && !lower.includes("chrome/")) browser = "Safari";

  let os = "";
  if (lower.includes("windows")) os = "Windows";
  else if (lower.includes("mac os x") || lower.includes("macintosh")) os = "macOS";
  else if (lower.includes("android")) os = "Android";
  else if (lower.includes("iphone") || lower.includes("ipad")) os = "iOS";
  else if (lower.includes("linux")) os = "Linux";

  return os ? `${browser} on ${os}` : browser;
}

function formatFieldDiffValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "None";
  if (field === "isActive" && typeof value === "boolean") {
    return value ? "Active" : "Deactivated";
  }
  if (field === "inStock" && typeof value === "boolean") {
    return value ? "In Stock" : "Out of Stock";
  }
  if (field === "price" && typeof value === "number") {
    return formatINR(value);
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.map(String).join(", ") : "None";
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function formatMetadataDetailValue(key: string, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if ((key === "amount" || key === "price") && typeof value === "number") {
    return formatINR(value);
  }
  if (key === "isGuest" && typeof value === "boolean") {
    return value ? "Guest Checkout" : "Signed-in Customer";
  }
  if (key === "inStock" && typeof value === "boolean") {
    return value ? "In Stock" : "Out of Stock";
  }
  if (key === "itemCount" && typeof value === "number") {
    return `${value} ${value === 1 ? "item" : "items"}`;
  }
  if (key === "paymentMethod" && typeof value === "string") {
    return value
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => String(item)).filter(Boolean);
    return items.length > 0 ? items.join(", ") : null;
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return null;
  return String(value);
}

export function extractAuditMetadataView(metadata?: Record<string, unknown> | null): {
  changeRows: Array<{ label: string; from: string; to: string }>;
  detailRows: Array<{ label: string; value: string }>;
} {
  if (!metadata) {
    return { changeRows: [], detailRows: [] };
  }

  const rawChanges =
    typeof metadata.changes === "object" && metadata.changes !== null
      ? (metadata.changes as Record<string, { from?: unknown; to?: unknown }>)
      : null;

  const changeRows = rawChanges
    ? Object.entries(rawChanges).map(([field, diff]) => ({
        label:
          FIELD_LABELS[field] ||
          field
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (c) => c.toUpperCase()),
        from: formatFieldDiffValue(field, diff?.from),
        to: formatFieldDiffValue(field, diff?.to),
      }))
    : [];

  const detailRows = Object.entries(metadata)
    .filter(([key]) => !IGNORED_METADATA_KEYS.has(key))
    .map(([key, val]) => {
      const formatted = formatMetadataDetailValue(key, val);
      if (!formatted) return null;
      return {
        label:
          METADATA_LABELS[key] ||
          key
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (c) => c.toUpperCase()),
        value: formatted,
      };
    })
    .filter((row): row is { label: string; value: string } => Boolean(row));

  return { changeRows, detailRows };
}

