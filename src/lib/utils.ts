import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateStringOrDate: string | Date): string {
  const d = new Date(dateStringOrDate);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatTime12h(dateStringOrDate: string | Date): string {
  const d = new Date(dateStringOrDate);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatDateParts(dateStringOrDate: string | Date): {
  date: string;
  time: string;
  full: string;
} {
  const d = new Date(dateStringOrDate);
  if (Number.isNaN(d.getTime())) {
    return { date: "—", time: "", full: "—" };
  }
  return {
    date: d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }),
    full: d.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }),
  };
}

export function formatShortDate(
  dateStringOrDate: string | Date,
  locale: "en-US" | "en-IN" = "en-US"
): string {
  const d = new Date(dateStringOrDate);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function generateInvoiceNumber(): string {
  const year = new Date().getFullYear();
  const randomStr = Math.floor(100000 + Math.random() * 900000);
  return `INV-${year}-${randomStr}`;
}

const INTERNAL_ERROR_PATTERNS = [
  /__TURBOPACK__/i,
  /invocation in\s+\//i,
  /prisma\.[a-z0-9_]+\./i,
  /does not exist in the current database/i,
  /\.next\/(dev|server)\//i,
  /PrismaClient[A-Za-z]*Error/i,
  /\bECONNREFUSED\b/i,
  /\bETIMEDOUT\b/i,
  /\bP\d{4}\b/,
];

export function sanitizeErrorText(
  rawMessage: string | null | undefined,
  fallback = "Something went wrong. Please try again shortly."
): string {
  if (!rawMessage || typeof rawMessage !== "string") return fallback;
  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;

  const looksInternal =
    (trimmed.includes("\n") && trimmed.length > 220) ||
    INTERNAL_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed));

  if (looksInternal) {
    if (
      /does not exist in the current database|ECONNREFUSED|Can't reach database/i.test(
        trimmed
      )
    ) {
      return "Our database service is temporarily unavailable or needs synchronization. Please try again shortly.";
    }
    return fallback;
  }

  return trimmed.length > 280 ? `${trimmed.slice(0, 277)}...` : trimmed;
}

export function getErrorMessage(
  error: unknown,
  fallback = "An unexpected error occurred."
): string {
  if (error instanceof Error && error.message) {
    return sanitizeErrorText(error.message, fallback);
  }
  if (typeof error === "string" && error.trim()) {
    return sanitizeErrorText(error, fallback);
  }
  return fallback;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/** Ensures redirect query params only target safe internal paths (blocks open redirects). */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}

/** Builds a clean /error page URL with sanitized status, title, message, and back path. */
export function buildErrorPageUrl(options: {
  status?: number | string;
  title?: string;
  message?: string;
  back?: string;
}): string {
  const params = new URLSearchParams();
  if (options.status !== undefined) params.set("status", String(options.status));
  if (options.title) params.set("title", options.title);
  if (options.message) {
    params.set("message", sanitizeErrorText(options.message));
  }
  if (options.back) {
    params.set("back", sanitizeRedirectPath(options.back, "/"));
  }
  const qs = params.toString();
  return qs ? `/error?${qs}` : "/error";
}

/** Appends a unique soft-delete suffix so unique columns (email, slug, name) can be reused later. */
export function buildSoftDeletedKey(value: string, id: string): string {
  return `${value}__deleted__${id}`;
}

