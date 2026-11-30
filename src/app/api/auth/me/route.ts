import { NextResponse } from "next/server";
import { clearAuthCookie, resolveAuthSession } from "@/lib/auth";
import {
  ACCOUNT_DEACTIVATED_CODE,
  ACCOUNT_DEACTIVATED_MESSAGE,
} from "@/lib/constants";
import { getErrorMessage } from "@/lib/utils";

export async function GET() {
  try {
    const resolution = await resolveAuthSession();

    if (resolution.status !== "authenticated") {
      const isDeactivated = resolution.status === "deactivated";
      const response = NextResponse.json({
        user: null,
        ...(isDeactivated
          ? {
              reason: "deactivated",
              code: ACCOUNT_DEACTIVATED_CODE,
              error: ACCOUNT_DEACTIVATED_MESSAGE,
            }
          : {}),
      });
      if (resolution.hasCookie) {
        clearAuthCookie(response);
      }
      return response;
    }

    const { user } = resolution;
    return NextResponse.json({
      user: {
        id: user.userId,
        _id: user.userId,
        name: user.name,
        email: user.email,
        role: user.role,
        roleId: user.roleId ?? null,
        roleName: user.roleName ?? null,
        permissions: user.permissions,
        createdAt: user.createdAt,
      },
    });
  } catch (error: unknown) {
    return NextResponse.json({ user: null, error: getErrorMessage(error) });
  }
}
