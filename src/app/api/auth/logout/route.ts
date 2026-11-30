import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookie, getCurrentUser } from "@/lib/auth";
import { toAuditActor } from "@/lib/activity";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const session = await getCurrentUser().catch(() => null);
  if (session) {
    await recordAuditLog({
      req,
      actor: toAuditActor(session),
      action: "auth.logout",
      category: "auth",
      entityType: "User",
      entityId: session.userId,
      entityLabel: session.email,
      summary: `${session.name} (${session.email}) signed out.`,
    });
  }

  const response = NextResponse.json({ success: true, message: "Logged out" });
  clearAuthCookie(response);
  return response;
}

