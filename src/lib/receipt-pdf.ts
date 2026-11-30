import {
  LineCapStyle,
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { computeClientRefundSummary } from "@/lib/refund-status";
import type { SafeReceiptOrder } from "@/lib/receipt-service";

const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const INNER_X = 24;
const INNER_WIDTH = PAGE_WIDTH - INNER_X * 2;
const BOTTOM_LIMIT = 56;
const SINGLE_PAGE_BOTTOM_SPACE = 56;

type RgbColor = ReturnType<typeof rgb>;

const COLORS = {
  pageBg: rgb(244 / 255, 247 / 255, 252 / 255),
  cardBg: rgb(249 / 255, 251 / 255, 255 / 255),
  cardBorder: rgb(219 / 255, 234 / 255, 254 / 255),
  waveLight: rgb(219 / 255, 234 / 255, 254 / 255),
  waveMid: rgb(191 / 255, 219 / 255, 254 / 255),
  waveDeep: rgb(96 / 255, 165 / 255, 250 / 255),
  brandBlue: rgb(37 / 255, 99 / 255, 235 / 255),
  brandBlueText: rgb(29 / 255, 78 / 255, 216 / 255),
  brandSoft: rgb(239 / 255, 246 / 255, 255 / 255),
  brandBorder: rgb(219 / 255, 234 / 255, 254 / 255),
  slate900: rgb(15 / 255, 23 / 255, 42 / 255),
  slate800: rgb(30 / 255, 41 / 255, 59 / 255),
  slate700: rgb(51 / 255, 65 / 255, 85 / 255),
  slate500: rgb(100 / 255, 116 / 255, 139 / 255),
  slate400: rgb(148 / 255, 163 / 255, 184 / 255),
  slate100: rgb(241 / 255, 245 / 255, 249 / 255),
  slate50: rgb(248 / 255, 250 / 255, 252 / 255),
  border: rgb(226 / 255, 232 / 255, 240 / 255),
  white: rgb(1, 1, 1),
  // Status palettes matching ReceiptView
  emeraldRing: rgb(209 / 255, 250 / 255, 229 / 255),
  emeraldSolid: rgb(16 / 255, 185 / 255, 129 / 255),
  emeraldBadge: rgb(5 / 255, 150 / 255, 105 / 255),
  emeraldBannerBg: rgb(236 / 255, 253 / 255, 245 / 255),
  emeraldBannerBorder: rgb(167 / 255, 243 / 255, 208 / 255),
  emeraldText: rgb(6 / 255, 78 / 255, 59 / 255),

  indigoRing: rgb(224 / 255, 231 / 255, 255 / 255),
  indigoSolid: rgb(79 / 255, 70 / 255, 229 / 255),
  indigoBannerBg: rgb(238 / 255, 242 / 255, 255 / 255),
  emeraldDotLight: rgb(110 / 255, 231 / 255, 183 / 255),
  indigoBannerBorder: rgb(199 / 255, 210 / 255, 254 / 255),
  indigoText: rgb(49 / 255, 46 / 255, 129 / 255),

  amberRing: rgb(254 / 255, 243 / 255, 199 / 255),
  amberSolid: rgb(245 / 255, 158 / 255, 11 / 255),
  amberBadge: rgb(217 / 255, 119 / 255, 6 / 255),
  amberBannerBg: rgb(255 / 255, 251 / 255, 235 / 255),
  amberBannerBorder: rgb(253 / 255, 230 / 255, 138 / 255),
  amberText: rgb(120 / 255, 53 / 255, 15 / 255),

  roseRing: rgb(255 / 255, 228 / 255, 230 / 255),
  roseSolid: rgb(244 / 255, 63 / 255, 94 / 255),
  roseBadge: rgb(225 / 255, 29 / 255, 72 / 255),
  roseBannerBg: rgb(255 / 255, 241 / 255, 242 / 255),
  roseBannerBorder: rgb(254 / 255, 205 / 255, 211 / 255),
  roseText: rgb(136 / 255, 19 / 255, 55 / 255),
};

function sanitizePdfText(raw: string | null | undefined): string {
  if (!raw) return "";
  return String(raw)
    .replace(/\u20B9/g, "INR ")
    .replace(/[\u2022\u25CF]/g, " - ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2192/g, "->")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ")
    .trim();
}

function formatNumberINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatPdfDate(input: string | Date | null | undefined): string {
  if (!input) return "-";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "-";
  return sanitizePdfText(
    d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  );
}

function formatPdfTime(input: string | Date | null | undefined): string {
  if (!input) return "-";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "-";
  return sanitizePdfText(
    d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
  );
}

function getMethodLabel(details?: SafeReceiptOrder["paymentDetails"]): string {
  if (!details) return "Online Payment";
  const method = details.method?.toLowerCase();
  if (method === "card" || details.cardLast4) {
    const brand = details.cardBrand || "Card";
    const type = details.cardType ? ` (${details.cardType})` : "";
    return sanitizePdfText(`${brand}${type}`);
  }
  if (method === "upi" && details.vpa) {
    return sanitizePdfText(`UPI (${details.vpa})`);
  }
  if (method === "netbanking" && details.bank) {
    return sanitizePdfText(`NetBanking - Bank: ${details.bank}`);
  }
  if (method === "wallet" && details.wallet) {
    return sanitizePdfText(`Wallet - ${details.wallet.toUpperCase()}`);
  }
  return sanitizePdfText(details.paymentMethod || "Razorpay");
}

function getBankReference(details?: SafeReceiptOrder["paymentDetails"]): string | null {
  if (!details) return null;
  const ref =
    details.upiTransactionId ||
    details.bankTransactionId ||
    details.rrn ||
    details.authCode ||
    null;
  return ref ? sanitizePdfText(ref) : null;
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return ["-"];

  const lines: string[] = [];
  for (const paragraph of clean.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          current = word;
        } else {
          let slice = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(slice + ch, fontSize) <= maxWidth) {
              slice += ch;
            } else {
              if (slice) lines.push(slice);
              slice = ch;
            }
          }
          current = slice;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : ["-"];
}

function buildRoundedRectPath(w: number, h: number, r: number): string {
  const cr = Math.min(r, w / 2, h / 2);
  return [
    `M ${cr} 0`,
    `H ${w - cr}`,
    `A ${cr} ${cr} 0 0 1 ${w} ${cr}`,
    `V ${h - cr}`,
    `A ${cr} ${cr} 0 0 1 ${w - cr} ${h}`,
    `H ${cr}`,
    `A ${cr} ${cr} 0 0 1 0 ${h - cr}`,
    `V ${cr}`,
    `A ${cr} ${cr} 0 0 1 ${cr} 0`,
    "Z",
  ].join(" ");
}

function drawRoundedBox(
  page: PDFPage,
  x: number,
  topY: number,
  w: number,
  h: number,
  r: number,
  opts: {
    color?: RgbColor;
    opacity?: number;
    borderColor?: RgbColor;
    borderWidth?: number;
  }
) {
  page.drawSvgPath(buildRoundedRectPath(w, h, r), {
    x,
    y: topY,
    color: opts.color,
    opacity: opts.opacity,
    borderColor: opts.borderColor,
    borderWidth: opts.borderWidth,
  });
}

/**
 * Draws a crisp vector Rupee symbol (`₹`) matching standard font metrics
 * because Helvetica WinAnsi does not encode U+20B9.
 */
function drawRupeeGlyph(
  page: PDFPage,
  x: number,
  baselineY: number,
  fontSize: number,
  color: RgbColor,
  bold = false
) {
  const s = fontSize / 10;
  const stroke = bold ? 0.95 * s : 0.78 * s;
  const w = 4.6 * s;
  const top = baselineY + 7.1 * s;
  const mid = baselineY + 4.9 * s;
  const bellyBottom = baselineY + 2.5 * s;

  // Top horizontal bar
  page.drawLine({
    start: { x, y: top },
    end: { x: x + w, y: top },
    thickness: stroke,
    color,
  });
  // Second horizontal bar
  page.drawLine({
    start: { x, y: mid },
    end: { x: x + w, y: mid },
    thickness: stroke,
    color,
  });
  // Curved/angled right bowl & diagonal leg
  page.drawLine({
    start: { x: x + 2.3 * s, y: top },
    end: { x: x + 3.4 * s, y: mid },
    thickness: stroke,
    color,
  });
  page.drawLine({
    start: { x: x + 3.4 * s, y: mid },
    end: { x: x + 1.4 * s, y: bellyBottom },
    thickness: stroke,
    color,
  });
  page.drawLine({
    start: { x: x + 0.3 * s, y: bellyBottom + 0.3 * s },
    end: { x: x + 1.4 * s, y: bellyBottom },
    thickness: stroke,
    color,
  });
  page.drawLine({
    start: { x: x + 0.5 * s, y: bellyBottom },
    end: { x: x + 4.1 * s, y: baselineY - 0.3 * s },
    thickness: stroke,
    color,
  });
}

function drawRupeeAmount(
  page: PDFPage,
  amount: number,
  x: number,
  baselineY: number,
  font: PDFFont,
  fontSize: number,
  color: RgbColor,
  opts?: { alignRight?: boolean; boldGlyph?: boolean }
) {
  const numText = formatNumberINR(amount);
  const glyphWidth = fontSize * 0.54;
  const numWidth = font.widthOfTextAtSize(numText, fontSize);
  const totalWidth = glyphWidth + numWidth;
  const startX = opts?.alignRight ? x - totalWidth : x;

  drawRupeeGlyph(
    page,
    startX,
    baselineY,
    fontSize,
    color,
    opts?.boldGlyph ?? true
  );
  page.drawText(numText, {
    x: startX + glyphWidth,
    y: baselineY,
    size: fontSize,
    font,
    color,
  });
}

type ReceiptIconName =
  | "credit-card"
  | "user"
  | "calculator"
  | "rotate-ccw"
  | "map-pin"
  | "scale"
  | "x-circle";

function drawLucideIcon(
  page: PDFPage,
  name: ReceiptIconName,
  x: number,
  topY: number,
  size: number,
  color: RgbColor,
  strokeWidth = 1.15
) {
  const s = size / 24;
  const strokeOpts = {
    x,
    y: topY,
    scale: s,
    borderColor: color,
    borderWidth: strokeWidth,
    borderLineCap: LineCapStyle.Round,
  };

  switch (name) {
    case "credit-card": {
      page.drawSvgPath(
        "M 4 5 H 20 A 2 2 0 0 1 22 7 V 17 A 2 2 0 0 1 20 19 H 4 A 2 2 0 0 1 2 17 V 7 A 2 2 0 0 1 4 5 Z M 2 10 H 22 M 6 14 H 8",
        strokeOpts
      );
      break;
    }
    case "user": {
      page.drawCircle({
        x: x + 12 * s,
        y: topY - 7 * s,
        size: 4 * s,
        borderColor: color,
        borderWidth: strokeWidth,
      });
      page.drawSvgPath(
        "M 19 21 v -2 a 4 4 0 0 0 -4 -4 H 9 a 4 4 0 0 0 -4 4 v 2",
        strokeOpts
      );
      break;
    }
    case "calculator": {
      page.drawSvgPath(
        "M 6 2 H 18 A 2 2 0 0 1 20 4 V 20 A 2 2 0 0 1 18 22 H 6 A 2 2 0 0 1 4 20 V 4 A 2 2 0 0 1 6 2 Z M 8 6 H 16 M 16 14 V 18",
        strokeOpts
      );
      const dots: Array<[number, number]> = [
        [8, 10],
        [12, 10],
        [16, 10],
        [8, 14],
        [12, 14],
        [8, 18],
        [12, 18],
      ];
      for (const [dx, dy] of dots) {
        page.drawCircle({
          x: x + dx * s,
          y: topY - dy * s,
          size: Math.max(0.45, 0.9 * s),
          color,
        });
      }
      break;
    }
    case "rotate-ccw": {
      page.drawSvgPath(
        "M 3 12 a 9 9 0 1 0 9 -9 9.75 9.75 0 0 0 -6.74 2.74 L 3 8 M 3 3 v 5 h 5",
        strokeOpts
      );
      break;
    }
    case "map-pin": {
      page.drawSvgPath(
        "M 20 10 c 0 4.993 -5.539 10.193 -7.399 11.799 a 1 1 0 0 1 -1.202 0 C 9.539 20.193 4 14.993 4 10 a 8 8 0 0 1 16 0",
        strokeOpts
      );
      page.drawCircle({
        x: x + 12 * s,
        y: topY - 10 * s,
        size: 3 * s,
        borderColor: color,
        borderWidth: strokeWidth,
      });
      break;
    }
    case "scale": {
      page.drawSvgPath(
        "M 12 3 v 18 M 19 8 l 3 8 a 5 5 0 0 1 -6 0 z V 7 M 3 7 h 1 a 17 17 0 0 0 8 -2 a 17 17 0 0 0 8 2 h 1 M 5 8 l 3 8 a 5 5 0 0 1 -6 0 z V 7 M 7 21 h 10",
        strokeOpts
      );
      break;
    }
    case "x-circle": {
      page.drawCircle({
        x: x + 12 * s,
        y: topY - 12 * s,
        size: 9.5 * s,
        borderColor: color,
        borderWidth: strokeWidth,
      });
      page.drawSvgPath("M 15 9 l -6 6 M 9 9 l 6 6", strokeOpts);
      break;
    }
  }
}

function drawPageShell(page: PDFPage, isFirstPage: boolean) {
  // Full-bleed receipt background (no extra outer page margin)
  page.drawRectangle({
    x: 0,
    y: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    color: COLORS.cardBg,
  });

  if (isFirstPage) {
    // Decorative top-right waves matching ReceiptView
    const waveScaleX = PAGE_WIDTH / 900;
    page.drawSvgPath(
      "M420,0 C560,75 700,15 900,95 L900,0 Z",
      {
        x: 0,
        y: PAGE_HEIGHT,
        scale: waveScaleX,
        color: COLORS.waveLight,
        opacity: 0.55,
      }
    );
    page.drawSvgPath(
      "M540,0 C680,105 790,55 900,145 L900,0 Z",
      {
        x: 0,
        y: PAGE_HEIGHT,
        scale: waveScaleX,
        color: COLORS.waveMid,
        opacity: 0.45,
      }
    );
  }
}

function drawBottomWaves(page: PDFPage) {
  // Decorative bottom waves matching ReceiptView, flush with bottom edge
  const bottomWaveScale = PAGE_WIDTH / 900;
  const bottomWaveTopY = 120 * bottomWaveScale;
  page.drawSvgPath(
    "M0,75 C220,25 480,110 900,30 L900,120 L0,120 Z",
    {
      x: 0,
      y: bottomWaveTopY,
      scale: bottomWaveScale,
      color: COLORS.waveMid,
      opacity: 0.45,
    }
  );
  page.drawSvgPath(
    "M0,95 C260,55 560,120 900,55 L900,120 L0,120 Z",
    {
      x: 0,
      y: bottomWaveTopY,
      scale: bottomWaveScale,
      color: COLORS.waveDeep,
      opacity: 0.3,
    }
  );
}

/**
 * Generates a PDF receipt replicating PaymentHub's ReceiptView layout and
 * status styling across Paid, Refunded, Partially Refunded, Pending, and Failed orders.
 */
export async function generateReceiptPdfBuffer(
  order: SafeReceiptOrder
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Receipt ${order.invoiceNumber}`);
  doc.setAuthor("PaymentHub Technologies Pvt. Ltd.");
  doc.setSubject(`GST Tax Invoice & Payment Receipt - ${order.invoiceNumber}`);

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  drawPageShell(page, true);
  let cursorY = PAGE_HEIGHT - 22;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < BOTTOM_LIMIT) {
      drawBottomWaves(page);
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      drawPageShell(page, false);
      cursorY = PAGE_HEIGHT - 22;
    }
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    opts?: {
      font?: PDFFont;
      size?: number;
      color?: RgbColor;
      alignRight?: boolean;
      alignCenter?: boolean;
    }
  ) => {
    const font = opts?.font ?? fontRegular;
    const size = opts?.size ?? 9;
    const color = opts?.color ?? COLORS.slate900;
    const safe = sanitizePdfText(text);
    const width = font.widthOfTextAtSize(safe, size);
    const drawX = opts?.alignCenter
      ? x - width / 2
      : opts?.alignRight
      ? x - width
      : x;
    page.drawText(safe, { x: drawX, y, size, font, color });
  };

  const statusLower = String(order.status || "").toLowerCase();
  const isPaid = statusLower === "paid" || statusLower === "succeeded";
  const isPartiallyRefunded = statusLower === "partially_refunded";
  const isRefunded = statusLower === "refunded";
  const isPaymentSettled = isPaid || isPartiallyRefunded || isRefunded;
  const isPending = statusLower === "pending";

  const currencyCode = (order.currency || "INR").toUpperCase();
  const refundSummary = computeClientRefundSummary(
    Number(order.amount),
    order.refundedAmount,
    order.refunds || []
  );
  const subtotal =
    order.receipt?.subtotal ?? Number((order.amount / 1.18).toFixed(2));
  const gstAmount =
    order.receipt?.vatAmount ?? Number((order.amount - subtotal).toFixed(2));
  const cgst = Number((gstAmount / 2).toFixed(2));
  const sgst = Number((gstAmount - cgst).toFixed(2));
  const issuedAt = order.receipt?.issuedAt || order.createdAt;
  const details = order.paymentDetails;
  const methodLabel = getMethodLabel(details);
  const bankReference = getBankReference(details);

  const palette = isPaid
    ? {
        ring: COLORS.emeraldRing,
        solid: COLORS.emeraldSolid,
        badge: COLORS.emeraldBadge,
        bannerBg: COLORS.emeraldBannerBg,
        bannerBorder: COLORS.emeraldBannerBorder,
        text: COLORS.emeraldText,
        heroTitle: "Payment Successful!",
        heroSubtitle: "Your order has been placed and payment is confirmed.",
        bannerTitle: "Payment Confirmed",
        badgeText: "PAID",
      }
    : isRefunded || isPartiallyRefunded
    ? {
        ring: COLORS.indigoRing,
        solid: COLORS.indigoSolid,
        badge: COLORS.indigoSolid,
        bannerBg: COLORS.indigoBannerBg,
        bannerBorder: COLORS.indigoBannerBorder,
        text: COLORS.indigoText,
        heroTitle: isRefunded ? "Order Refunded" : "Partially Refunded",
        heroSubtitle: isRefunded
          ? `INR ${formatNumberINR(refundSummary.processedAmount)} has been refunded for this order.`
          : `INR ${formatNumberINR(refundSummary.processedAmount)} refunded out of INR ${formatNumberINR(Number(order.amount))}.`,
        bannerTitle: isRefunded
          ? "Full Refund Processed"
          : "Partial Refund Processed",
        badgeText: isRefunded ? "REFUNDED" : "PARTIAL REFUND",
      }
    : isPending
    ? {
        ring: COLORS.amberRing,
        solid: COLORS.amberSolid,
        badge: COLORS.amberBadge,
        bannerBg: COLORS.amberBannerBg,
        bannerBorder: COLORS.amberBannerBorder,
        text: COLORS.amberText,
        heroTitle: "Payment Pending",
        heroSubtitle:
          "Your order has been created and is awaiting payment confirmation.",
        bannerTitle: "Payment Pending Confirmation",
        badgeText: "PENDING",
      }
    : {
        ring: COLORS.roseRing,
        solid: COLORS.roseSolid,
        badge: COLORS.roseBadge,
        bannerBg: COLORS.roseBannerBg,
        bannerBorder: COLORS.roseBannerBorder,
        text: COLORS.roseText,
        heroTitle: "Payment Failed / Incomplete",
        heroSubtitle:
          details?.errorDescription ||
          "This payment attempt did not complete. Please review the details below.",
        bannerTitle: "Payment Failed / Incomplete",
        badgeText: "FAILED",
      };

  // =========================================================================
  // 1. Hero Status Burst (Top Center matching ReceiptView)
  // =========================================================================
  const heroCenterX = PAGE_WIDTH / 2;
  const heroCircleY = cursorY - 24;

  page.drawCircle({
    x: heroCenterX,
    y: heroCircleY,
    size: 24,
    color: palette.ring,
  });
  page.drawCircle({
    x: heroCenterX,
    y: heroCircleY,
    size: 16.5,
    color: palette.solid,
  });

  if (isPaid) {
    // 4 burst dots around emerald circle
    page.drawCircle({ x: heroCenterX + 24, y: heroCircleY + 21, size: 2.3, color: COLORS.emeraldSolid });
    page.drawCircle({ x: heroCenterX - 25, y: heroCircleY + 9, size: 1.8, color: COLORS.emeraldSolid });
    page.drawCircle({ x: heroCenterX - 22, y: heroCircleY - 21, size: 2.3, color: COLORS.emeraldDotLight });
    page.drawCircle({ x: heroCenterX + 24, y: heroCircleY - 12, size: 1.8, color: COLORS.emeraldSolid });

    // Checkmark inside circle
    page.drawLine({
      start: { x: heroCenterX - 5.8, y: heroCircleY - 0.5 },
      end: { x: heroCenterX - 1.5, y: heroCircleY - 4.8 },
      thickness: 2.3,
      color: COLORS.white,
    });
    page.drawLine({
      start: { x: heroCenterX - 1.5, y: heroCircleY - 4.8 },
      end: { x: heroCenterX + 6.2, y: heroCircleY + 4.4 },
      thickness: 2.3,
      color: COLORS.white,
    });
  } else if (isRefunded || isPartiallyRefunded) {
    // Circular arrow (RotateCcw)
    page.drawSvgPath(
      "M 3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M 3 3v5h5",
      {
        x: heroCenterX - 8.5,
        y: heroCircleY + 8.5,
        scale: 0.7,
        borderColor: COLORS.white,
        borderWidth: 1.8,
      }
    );
  } else if (isPending) {
    // Clock ring + hands
    page.drawCircle({
      x: heroCenterX,
      y: heroCircleY,
      size: 7.5,
      borderColor: COLORS.white,
      borderWidth: 1.8,
    });
    page.drawLine({
      start: { x: heroCenterX, y: heroCircleY },
      end: { x: heroCenterX, y: heroCircleY + 4.2 },
      thickness: 1.8,
      color: COLORS.white,
    });
    page.drawLine({
      start: { x: heroCenterX, y: heroCircleY },
      end: { x: heroCenterX + 3.4, y: heroCircleY - 1.8 },
      thickness: 1.8,
      color: COLORS.white,
    });
  } else {
    // X mark for failed
    page.drawLine({
      start: { x: heroCenterX - 5, y: heroCircleY + 5 },
      end: { x: heroCenterX + 5, y: heroCircleY - 5 },
      thickness: 2.2,
      color: COLORS.white,
    });
    page.drawLine({
      start: { x: heroCenterX - 5, y: heroCircleY - 5 },
      end: { x: heroCenterX + 5, y: heroCircleY + 5 },
      thickness: 2.2,
      color: COLORS.white,
    });
  }

  cursorY -= 64;
  drawText(palette.heroTitle, heroCenterX, cursorY, {
    font: fontBold,
    size: 16,
    color: COLORS.slate900,
    alignCenter: true,
  });
  cursorY -= 14;

  const heroSubLines = wrapText(
    palette.heroSubtitle,
    fontRegular,
    8.8,
    INNER_WIDTH - 40
  ).slice(0, 2);
  for (const line of heroSubLines) {
    drawText(line, heroCenterX, cursorY, {
      size: 8.8,
      color: COLORS.slate700,
      alignCenter: true,
    });
    cursorY -= 12;
  }
  cursorY -= 8;

  // =========================================================================
  // 2. Company Info + Tax Invoice Metadata Card
  // =========================================================================
  const infoCardH = 88;
  drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, infoCardH, 10, {
    color: COLORS.white,
    borderColor: COLORS.border,
    borderWidth: 1,
  });

  // Left: Logo mark + Company details
  const logoBoxX = INNER_X + 16;
  const logoBoxTopY = cursorY - 14;
  drawRoundedBox(page, logoBoxX, logoBoxTopY, 32, 32, 7, {
    color: COLORS.brandBlue,
  });
  page.drawSvgPath(
    "M12 2L2 22h4.5l2.5-5.5h6l2.5 5.5H22L12 2zm0 6.5l2 4.5h-4l2-4.5z",
    {
      x: logoBoxX + 6.5,
      y: logoBoxTopY - 6.5,
      scale: 0.78,
      color: COLORS.white,
    }
  );

  drawText(
    "PaymentHub Technologies Pvt. Ltd.",
    logoBoxX + 42,
    cursorY - 25,
    { font: fontBold, size: 10.5, color: COLORS.slate900 }
  );
  drawLucideIcon(page, "map-pin", logoBoxX + 42, cursorY - 30.5, 9, COLORS.brandBlue, 1.3);
  drawText(
    "HSR Layout Sector 2, Bengaluru, Karnataka 560102, India",
    logoBoxX + 54,
    cursorY - 38,
    { size: 7.6, color: COLORS.slate500 }
  );

  const splitX = INNER_X + INNER_WIDTH * 0.59;
  page.drawLine({
    start: { x: logoBoxX, y: cursorY - 56 },
    end: { x: splitX - 14, y: cursorY - 56 },
    thickness: 0.8,
    color: COLORS.slate100,
  });

  drawLucideIcon(page, "scale", logoBoxX, cursorY - 63.5, 9, COLORS.brandBlue, 1.3);
  drawText("GSTIN:", logoBoxX + 12, cursorY - 71, {
    size: 7.8,
    color: COLORS.slate700,
  });
  drawText("29AABCA1234F1Z5", logoBoxX + 42, cursorY - 71, {
    font: fontBold,
    size: 7.8,
    color: COLORS.slate900,
  });
  drawText("|  Place of Supply: Karnataka (29)", logoBoxX + 126, cursorY - 71, {
    size: 7.8,
    color: COLORS.slate700,
  });

  // Vertical divider
  page.drawLine({
    start: { x: splitX, y: cursorY - 12 },
    end: { x: splitX, y: cursorY - infoCardH + 12 },
    thickness: 0.9,
    color: COLORS.border,
  });

  // Right: Tax Invoice badge + Invoice No / Issue Date / Issue Time
  const rightColX = splitX + 16;
  const badgeW = Math.min(170, INNER_X + INNER_WIDTH - rightColX - 14);
  drawRoundedBox(page, rightColX, cursorY - 12, badgeW, 17, 5, {
    color: COLORS.brandSoft,
    borderColor: COLORS.brandBorder,
    borderWidth: 0.8,
  });
  drawText("TAX INVOICE & PAYMENT RECEIPT", rightColX + badgeW / 2, cursorY - 23.5, {
    font: fontBold,
    size: 7.2,
    color: COLORS.brandBlueText,
    alignCenter: true,
  });

  const metaRows = [
    ["Invoice No.", `: ${order.invoiceNumber}`, true],
    ["Issue Date", `: ${formatPdfDate(issuedAt)}`, false],
    ["Issue Time", `: ${formatPdfTime(issuedAt)}`, false],
  ] as const;
  metaRows.forEach(([label, val, boldVal], idx) => {
    const ry = cursorY - 43 - idx * 14.5;
    drawText(label, rightColX, ry, { size: 8.2, color: COLORS.slate500 });
    drawText(val, rightColX + 54, ry, {
      font: boldVal ? fontBold : fontRegular,
      size: 8.4,
      color: boldVal ? COLORS.slate900 : COLORS.slate800,
    });
  });

  cursorY -= infoCardH + 12;

  // =========================================================================
  // 3. Status Banner Card
  // =========================================================================
  const bannerH = 42;
  drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, bannerH, 10, {
    color: palette.bannerBg,
    borderColor: palette.bannerBorder,
    borderWidth: 1,
  });

  const bannerIconX = INNER_X + 24;
  const bannerIconY = cursorY - bannerH / 2;
  page.drawCircle({ x: bannerIconX, y: bannerIconY, size: 11, color: palette.solid });
  if (isPaid) {
    page.drawLine({
      start: { x: bannerIconX - 4, y: bannerIconY - 0.3 },
      end: { x: bannerIconX - 1, y: bannerIconY - 3.3 },
      thickness: 1.8,
      color: COLORS.white,
    });
    page.drawLine({
      start: { x: bannerIconX - 1, y: bannerIconY - 3.3 },
      end: { x: bannerIconX + 4.2, y: bannerIconY + 3 },
      thickness: 1.8,
      color: COLORS.white,
    });
  } else if (isRefunded || isPartiallyRefunded) {
    page.drawSvgPath(
      "M 3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M 3 3v5h5",
      {
        x: bannerIconX - 5.5,
        y: bannerIconY + 5.5,
        scale: 0.45,
        borderColor: COLORS.white,
        borderWidth: 1.5,
      }
    );
  } else if (isPending) {
    page.drawCircle({
      x: bannerIconX,
      y: bannerIconY,
      size: 5,
      borderColor: COLORS.white,
      borderWidth: 1.4,
    });
    page.drawLine({
      start: { x: bannerIconX, y: bannerIconY },
      end: { x: bannerIconX, y: bannerIconY + 2.8 },
      thickness: 1.4,
      color: COLORS.white,
    });
    page.drawLine({
      start: { x: bannerIconX, y: bannerIconY },
      end: { x: bannerIconX + 2.2, y: bannerIconY - 1.2 },
      thickness: 1.4,
      color: COLORS.white,
    });
  } else {
    page.drawLine({
      start: { x: bannerIconX - 3.5, y: bannerIconY + 3.5 },
      end: { x: bannerIconX + 3.5, y: bannerIconY - 3.5 },
      thickness: 1.7,
      color: COLORS.white,
    });
    page.drawLine({
      start: { x: bannerIconX - 3.5, y: bannerIconY - 3.5 },
      end: { x: bannerIconX + 3.5, y: bannerIconY + 3.5 },
      thickness: 1.7,
      color: COLORS.white,
    });
  }

  const bannerSub = details?.paidAt
    ? `Paid on ${formatPdfDate(details.paidAt)} at ${formatPdfTime(
        details.paidAt
      )} via ${methodLabel}`
    : `Gateway: ${String(order.paymentGateway || "razorpay").toUpperCase()} - ${methodLabel}`;

  drawText(palette.bannerTitle, INNER_X + 44, cursorY - 16.5, {
    font: fontBold,
    size: 9.2,
    color: palette.text,
  });
  drawText(bannerSub, INNER_X + 44, cursorY - 30, {
    size: 7.8,
    color: palette.text,
  });

  // Solid Status Badge Pill on Right
  const pillW = Math.max(52, fontBold.widthOfTextAtSize(palette.badgeText, 7.6) + 20);
  const pillX = INNER_X + INNER_WIDTH - pillW - 14;
  drawRoundedBox(page, pillX, cursorY - 11.5, pillW, 19, 6, {
    color: palette.badge,
  });
  drawText(palette.badgeText, pillX + pillW / 2, cursorY - 23.5, {
    font: fontBold,
    size: 7.6,
    color: COLORS.white,
    alignCenter: true,
  });

  cursorY -= bannerH + 14;

  // =========================================================================
  // Horizontal Detail Section Helper (matching ReceiptDetailRow)
  // =========================================================================
  const drawDetailRowSection = (
    title: string,
    icon: ReceiptIconName,
    fields: Array<{ label: string; value: string }>,
    failureAlert?: string | null
  ) => {
    const colCount = Math.max(1, fields.length);
    const colW = (INNER_WIDTH - 24) / colCount;
    const failureLines = failureAlert
      ? wrapText(failureAlert, fontRegular, 8, INNER_WIDTH - 64)
      : [];
    const failureBoxH = failureAlert ? failureLines.length * 11 + 26 : 0;
    const cardH = 44 + (failureAlert ? failureBoxH + 12 : 0);

    ensureSpace(cardH + 28);

    // Section title with matching Lucide vector icon
    drawLucideIcon(page, icon, INNER_X + 1, cursorY + 0.5, 11, COLORS.brandBlue, 1.45);
    drawText(title, INNER_X + 16, cursorY - 8.5, {
      font: fontBold,
      size: 9.8,
      color: COLORS.slate900,
    });
    cursorY -= 16;

    drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, cardH, 10, {
      color: COLORS.white,
      borderColor: COLORS.border,
      borderWidth: 1,
    });

    fields.forEach((field, idx) => {
      const fx = INNER_X + 14 + idx * colW;
      if (idx > 0) {
        page.drawLine({
          start: { x: fx - 8, y: cursorY - 10 },
          end: { x: fx - 8, y: cursorY - 34 },
          thickness: 0.8,
          color: COLORS.border,
        });
      }
      drawText(field.label, fx, cursorY - 16, {
        size: 7.5,
        color: COLORS.slate500,
      });
      const valLine = wrapText(field.value, fontBold, 8.6, colW - 14)[0] || "-";
      drawText(valLine, fx, cursorY - 29, {
        font: fontBold,
        size: 8.6,
        color: COLORS.slate900,
      });
    });

    if (failureAlert) {
      const sepY = cursorY - 44;
      page.drawLine({
        start: { x: INNER_X + 12, y: sepY },
        end: { x: INNER_X + INNER_WIDTH - 12, y: sepY },
        thickness: 0.8,
        color: COLORS.slate100,
      });
      const boxTop = sepY - 8;
      drawRoundedBox(
        page,
        INNER_X + 12,
        boxTop,
        INNER_WIDTH - 24,
        failureBoxH,
        8,
        {
          color: COLORS.roseBannerBg,
          borderColor: COLORS.roseBannerBorder,
          borderWidth: 0.8,
        }
      );
      drawLucideIcon(page, "x-circle", INNER_X + 21, boxTop - 6.5, 9.5, COLORS.roseBadge, 1.4);
      drawText("Failure Reason", INNER_X + 34, boxTop - 13, {
        font: fontBold,
        size: 7.8,
        color: COLORS.roseBadge,
      });
      failureLines.forEach((line, i) => {
        drawText(line, INNER_X + 34, boxTop - 25 - i * 11, {
          size: 8,
          color: COLORS.roseText,
        });
      });
    }

    cursorY -= cardH + 14;
  };

  // 4. Transaction & Payment Proof
  const transactionFields: Array<{ label: string; value: string }> = [
    { label: "Payment Method", value: methodLabel },
    ...(details?.cardLast4
      ? [{ label: "Card Last 4 Digits", value: details.cardLast4 }]
      : []),
    ...(order.razorpayPaymentId
      ? [{ label: "Razorpay Payment ID", value: order.razorpayPaymentId }]
      : []),
    ...(bankReference
      ? [{ label: "Bank Reference No.", value: bankReference }]
      : []),
  ];
  const failureReasonText =
    !isPaymentSettled && !isPending && details?.errorDescription
      ? details.errorCode
        ? `${details.errorDescription} (${details.errorCode})`
        : details.errorDescription
      : null;

  drawDetailRowSection(
    "Transaction & Payment Proof",
    "credit-card",
    transactionFields,
    failureReasonText
  );

  // 5. Customer Details
  const customerFields: Array<{ label: string; value: string }> = [
    { label: "Customer Name", value: order.user?.name || "Customer" },
    {
      label: "Email Address",
      value: details?.email || order.user?.email || "-",
    },
    ...(details?.contact
      ? [{ label: "Phone Number", value: details.contact }]
      : []),
  ];
  drawDetailRowSection("Customer Details", "user", customerFields);

  // =========================================================================
  // 6. Itemized Line Items Table (rounded card matching ReceiptView)
  // =========================================================================
  const lineItems =
    order.product?.items && order.product.items.length > 0
      ? order.product.items
      : [
          {
            title: order.product?.title || "Tech Product Order",
            price: subtotal,
            quantity: 1,
          },
        ];

  const colDescX = INNER_X + 14;
  const colGstX = INNER_X + 276;
  const colQtyX = INNER_X + 340;
  const colRateX = INNER_X + 434;
  const colTotalX = INNER_X + INNER_WIDTH - 14;

  const computedRows = lineItems.map((item) => {
    const qty = item.quantity || 1;
    const rate = Number(item.price || 0);
    const lineTotal = rate * qty;
    const descLines = wrapText(item.title || "Item", fontBold, 8.8, 240);
    const rowH = Math.max(28, descLines.length * 11 + 16);
    return { qty, rate, lineTotal, descLines, rowH };
  });

  const tableHeaderH = 26;
  const totalTableH =
    tableHeaderH + computedRows.reduce((sum, r) => sum + r.rowH, 0);

  ensureSpace(Math.min(totalTableH, 120) + 14);

  // Draw rounded outer table card when all items fit on current page
  const tableFitsSinglePage = cursorY - totalTableH >= BOTTOM_LIMIT;
  if (tableFitsSinglePage) {
    drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, totalTableH, 10, {
      color: COLORS.white,
      borderColor: COLORS.border,
      borderWidth: 1,
    });
  }

  // Table header band
  page.drawRectangle({
    x: INNER_X + 1,
    y: cursorY - tableHeaderH,
    width: INNER_WIDTH - 2,
    height: tableHeaderH - 1,
    color: COLORS.slate50,
  });
  page.drawLine({
    start: { x: INNER_X, y: cursorY - tableHeaderH },
    end: { x: INNER_X + INNER_WIDTH, y: cursorY - tableHeaderH },
    thickness: 0.9,
    color: COLORS.border,
  });

  drawText("Description", colDescX, cursorY - 16, {
    font: fontBold,
    size: 7.8,
    color: COLORS.slate700,
  });
  drawText("GST Rate", colGstX, cursorY - 16, {
    font: fontBold,
    size: 7.8,
    color: COLORS.slate700,
    alignCenter: true,
  });
  drawText("Quantity", colQtyX, cursorY - 16, {
    font: fontBold,
    size: 7.8,
    color: COLORS.slate700,
    alignCenter: true,
  });
  drawText("Unit Rate", colRateX, cursorY - 16, {
    font: fontBold,
    size: 7.8,
    color: COLORS.slate700,
    alignRight: true,
  });
  drawText("Taxable Amount", colTotalX, cursorY - 16, {
    font: fontBold,
    size: 7.8,
    color: COLORS.slate700,
    alignRight: true,
  });
  cursorY -= tableHeaderH;

  computedRows.forEach((row, idx) => {
    if (!tableFitsSinglePage) {
      ensureSpace(row.rowH + 6);
      page.drawRectangle({
        x: INNER_X,
        y: cursorY - row.rowH,
        width: INNER_WIDTH,
        height: row.rowH,
        color: COLORS.white,
        borderColor: COLORS.border,
        borderWidth: 0.8,
      });
    } else if (idx > 0) {
      page.drawLine({
        start: { x: INNER_X + 1, y: cursorY },
        end: { x: INNER_X + INNER_WIDTH - 1, y: cursorY },
        thickness: 0.7,
        color: COLORS.slate100,
      });
    }

    const midY = cursorY - 17;
    row.descLines.forEach((line, i) => {
      drawText(line, colDescX, midY - i * 11, {
        font: fontBold,
        size: 8.8,
        color: COLORS.slate900,
      });
    });
    drawText("18%", colGstX, midY, {
      size: 8.6,
      color: COLORS.slate700,
      alignCenter: true,
    });
    drawText(String(row.qty), colQtyX, midY, {
      size: 8.6,
      color: COLORS.slate800,
      alignCenter: true,
    });
    drawRupeeAmount(page, row.rate, colRateX, midY, fontRegular, 8.6, COLORS.slate700, {
      alignRight: true,
      boldGlyph: false,
    });
    drawRupeeAmount(
      page,
      row.lineTotal,
      colTotalX,
      midY,
      fontBold,
      8.8,
      COLORS.slate900,
      { alignRight: true, boldGlyph: true }
    );

    cursorY -= row.rowH;
  });

  cursorY -= 14;

  // =========================================================================
  // 7. Tax Summary + Total Paid Box (matching ReceiptView)
  // =========================================================================
  ensureSpace(84);
  drawLucideIcon(page, "calculator", INNER_X + 1, cursorY + 0.5, 11, COLORS.brandBlue, 1.45);
  drawText("Tax Summary", INNER_X + 16, cursorY - 8.5, {
    font: fontBold,
    size: 9.8,
    color: COLORS.slate900,
  });
  cursorY -= 16;

  const taxBoxH = 56;
  drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, taxBoxH, 10, {
    color: COLORS.white,
    borderColor: COLORS.border,
    borderWidth: 1,
  });

  // 3 tax columns on left
  const taxColX1 = INNER_X + 16;
  const taxColX2 = INNER_X + 142;
  const taxColX3 = INNER_X + 244;

  page.drawLine({
    start: { x: taxColX2 - 14, y: cursorY - 12 },
    end: { x: taxColX2 - 14, y: cursorY - taxBoxH + 12 },
    thickness: 0.8,
    color: COLORS.border,
  });
  page.drawLine({
    start: { x: taxColX3 - 14, y: cursorY - 12 },
    end: { x: taxColX3 - 14, y: cursorY - taxBoxH + 12 },
    thickness: 0.8,
    color: COLORS.border,
  });

  drawText("Taxable Value Subtotal", taxColX1, cursorY - 21, {
    size: 7.5,
    color: COLORS.slate500,
  });
  drawRupeeAmount(page, subtotal, taxColX1, cursorY - 37, fontBold, 9.5, COLORS.slate900);

  drawText("CGST (9%)", taxColX2, cursorY - 21, {
    size: 7.5,
    color: COLORS.slate500,
  });
  drawRupeeAmount(page, cgst, taxColX2, cursorY - 37, fontBold, 9.5, COLORS.slate900);

  drawText("SGST (9%)", taxColX3, cursorY - 21, {
    size: 7.5,
    color: COLORS.slate500,
  });
  drawRupeeAmount(page, sgst, taxColX3, cursorY - 37, fontBold, 9.5, COLORS.slate900);

  // Highlighted Total Paid Box on Right
  const totalBoxW = 166;
  const totalBoxX = INNER_X + INNER_WIDTH - totalBoxW - 10;
  drawRoundedBox(page, totalBoxX, cursorY - 7, totalBoxW, taxBoxH - 14, 8, {
    color: COLORS.brandSoft,
    borderColor: COLORS.brandBorder,
    borderWidth: 0.9,
  });
  drawText(
    `Total Paid (${currencyCode})`,
    totalBoxX + totalBoxW - 12,
    cursorY - 20,
    {
      font: fontBold,
      size: 8.2,
      color: COLORS.brandBlueText,
      alignRight: true,
    }
  );
  drawRupeeAmount(
    page,
    Number(order.amount),
    totalBoxX + totalBoxW - 12,
    cursorY - 38,
    fontBold,
    13.5,
    COLORS.brandBlue,
    { alignRight: true, boldGlyph: true }
  );

  cursorY -= taxBoxH + 14;

  // =========================================================================
  // 8. Refund Summary & History (when refunds exist or refunded > 0)
  // =========================================================================
  if (
    (order.refunds && order.refunds.length > 0) ||
    refundSummary.processedAmount > 0
  ) {
    ensureSpace(84);
    drawLucideIcon(page, "rotate-ccw", INNER_X + 1, cursorY + 0.5, 11, COLORS.brandBlue, 1.45);
    drawText("Refund Summary & History", INNER_X + 16, cursorY - 8.5, {
      font: fontBold,
      size: 9.8,
      color: COLORS.slate900,
    });
    cursorY -= 16;

    const sumH = 44;
    drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, sumH, 9, {
      color: COLORS.slate50,
      borderColor: COLORS.border,
      borderWidth: 0.9,
    });
    drawText("Total Paid", INNER_X + 14, cursorY - 16, {
      size: 7.6,
      color: COLORS.slate500,
    });
    drawRupeeAmount(
      page,
      Number(order.amount),
      INNER_X + 14,
      cursorY - 31,
      fontBold,
      9.2,
      COLORS.slate900
    );

    drawText("Total Refunded", INNER_X + 184, cursorY - 16, {
      size: 7.6,
      color: COLORS.slate500,
    });
    drawRupeeAmount(
      page,
      refundSummary.processedAmount,
      INNER_X + 184,
      cursorY - 31,
      fontBold,
      9.2,
      COLORS.indigoSolid
    );

    drawText("Remaining Balance", INNER_X + 354, cursorY - 16, {
      size: 7.6,
      color: COLORS.slate500,
    });
    drawRupeeAmount(
      page,
      refundSummary.remainingRefundable,
      INNER_X + 354,
      cursorY - 31,
      fontBold,
      9.2,
      COLORS.slate900
    );

    cursorY -= sumH + 8;

    for (const ref of order.refunds || []) {
      const reasonLines = wrapText(
        ref.reason || "-",
        fontRegular,
        8.2,
        INNER_WIDTH - 130
      );
      const noteLines = ref.adminNote
        ? wrapText(
            `Admin note: ${ref.adminNote}`,
            fontRegular,
            7.8,
            INNER_WIDTH - 28
          )
        : [];
      const refIds = [
        ref.razorpayRefundId ? `Refund ID: ${ref.razorpayRefundId}` : null,
        ref.rrn ? `Bank RRN: ${ref.rrn}` : null,
      ]
        .filter(Boolean)
        .join("  -  ");
      const rowH =
        28 +
        reasonLines.length * 11 +
        noteLines.length * 11 +
        (refIds ? 13 : 0);

      ensureSpace(rowH + 8);
      drawRoundedBox(page, INNER_X, cursorY, INNER_WIDTH, rowH, 8, {
        color: COLORS.white,
        borderColor: COLORS.border,
        borderWidth: 0.9,
      });

      drawRupeeAmount(
        page,
        Number(ref.amount),
        INNER_X + 12,
        cursorY - 16,
        fontBold,
        9,
        COLORS.slate900
      );
      const amtW = 8 + fontBold.widthOfTextAtSize(formatNumberINR(Number(ref.amount)), 9);
      const refMeta = `[${String(ref.status).toUpperCase()}]  ${String(
        ref.speedProcessed || ref.speedRequested || "normal"
      ).toUpperCase()}  -  Requested by ${ref.requestedBy}`;
      drawText(refMeta, INNER_X + 18 + amtW, cursorY - 16, {
        font: fontBold,
        size: 7.6,
        color: COLORS.slate500,
      });
      drawText(
        `${formatPdfDate(ref.processedAt || ref.createdAt)} ${formatPdfTime(
          ref.processedAt || ref.createdAt
        )}`,
        INNER_X + INNER_WIDTH - 12,
        cursorY - 16,
        { size: 7.6, color: COLORS.slate400, alignRight: true }
      );

      let lineY = cursorY - 30;
      for (const rl of reasonLines) {
        drawText(rl, INNER_X + 12, lineY, {
          size: 8.2,
          color: COLORS.slate700,
        });
        lineY -= 11;
      }
      for (const nl of noteLines) {
        drawText(nl, INNER_X + 12, lineY, {
          size: 7.8,
          color: COLORS.slate500,
        });
        lineY -= 11;
      }
      if (refIds) {
        drawText(refIds, INNER_X + 12, lineY, {
          size: 7.6,
          color: COLORS.slate500,
        });
      }

      cursorY -= rowH + 6;
    }

    cursorY -= 8;
  }

  // =========================================================================
  // 9. Official Footer
  // =========================================================================
  ensureSpace(34);
  drawText(
    "This is a computer-generated GST Tax Invoice and does not require a physical signature.",
    heroCenterX,
    cursorY - 12,
    { size: 7.8, color: COLORS.slate500, alignCenter: true }
  );
  drawText("PaymentHub - Authorized Receipt", heroCenterX, cursorY - 25, {
    font: fontBold,
    size: 8.2,
    color: COLORS.slate700,
    alignCenter: true,
  });

  // Fit single-page receipt height snugly so there is no extra bottom whitespace
  const footerBottomY = cursorY - 25;
  if (doc.getPageCount() === 1 && footerBottomY > SINGLE_PAGE_BOTTOM_SPACE) {
    const trim = footerBottomY - SINGLE_PAGE_BOTTOM_SPACE;
    page.translateContent(0, -trim);
    page.setSize(PAGE_WIDTH, PAGE_HEIGHT - trim);
  }
  drawBottomWaves(page);

  return doc.save();
}
