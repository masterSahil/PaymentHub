export type OtpEmailPurpose = "register" | "verify_email";

export interface SendOtpEmailInput {
  to: string;
  otp: string;
  purpose: OtpEmailPurpose;
  recipientName?: string;
  expiresInMinutes: number;
}

export interface SendOtpEmailResult {
  delivered: boolean;
  transport: "resend" | "dev_console";
  devOtp?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function buildOtpEmailContent(input: SendOtpEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = input.recipientName?.trim()
    ? escapeHtml(input.recipientName.trim())
    : "there";
  const isRegister = input.purpose === "register";
  const heading = isRegister
    ? "Verify your email to create your PaymentHub account"
    : "Verify your PaymentHub email address";
  const intro = isRegister
    ? "Use the 6-digit verification code below to finish creating your PaymentHub account and link any guest receipts placed with this email."
    : "Use the 6-digit verification code below to verify your email address and unlock your receipts across devices.";

  const subject = `${input.otp} is your PaymentHub verification code`;

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 16px;">
          <div style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#2563eb;margin-bottom:8px;">PaymentHub</div>
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0f172a;">${heading}</h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">Hi ${safeName},</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">${intro}</p>
          <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;margin-bottom:6px;">Verification Code</div>
            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.22em;color:#0f172a;">${escapeHtml(input.otp)}</div>
          </div>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#64748b;">
            This code expires in <strong>${input.expiresInMinutes} minutes</strong>. Never share it with anyone.
          </p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">
            If you did not request this code, you can safely ignore this email.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${input.recipientName?.trim() || "there"},`,
    "",
    heading,
    intro,
    "",
    `Your verification code: ${input.otp}`,
    `This code expires in ${input.expiresInMinutes} minutes.`,
    "",
    "If you did not request this code, you can safely ignore this email.",
  ].join("\n");

  return { subject, html, text };
}

/**
 * Sends a 6-digit verification OTP via Resend in production, or falls back
 * to a server-console preview when running locally without RESEND_API_KEY.
 */
export async function sendVerificationOtpEmail(
  input: SendOtpEmailInput
): Promise<SendOtpEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() || "PaymentHub <onboarding@resend.dev>";
  const { subject, html, text } = buildOtpEmailContent(input);

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Email verification provider is not configured. Set RESEND_API_KEY and EMAIL_FROM."
      );
    }

    console.info(
      `\n[Email Dev Preview] Purpose: ${input.purpose} | To: ${input.to} | OTP: ${input.otp} (expires in ${input.expiresInMinutes}m)\n`
    );

    return {
      delivered: true,
      transport: "dev_console",
      ...(process.env.NODE_ENV === "development" ? { devOtp: input.otp } : {}),
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error("[Resend Email Error]", res.status, errText);
    throw new Error("Failed to deliver verification email. Please try again.");
  }

  return { delivered: true, transport: "resend" };
}

