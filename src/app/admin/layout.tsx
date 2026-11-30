import React from "react";
import AdminWorkspaceShell from "@/components/admin/AdminWorkspaceShell";
import { resolveAuthSession } from "@/lib/auth";
import { isAdminPortalUser } from "@/lib/permissions";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const resolution = await resolveAuthSession();

  if (resolution.status === "deactivated") {
    redirect("/login?reason=deactivated");
  }

  if (
    resolution.status !== "authenticated" ||
    !isAdminPortalUser(resolution.user)
  ) {
    redirect("/login");
  }

  const session = resolution.user;

  return (
    <AdminWorkspaceShell
      adminName={session.name || "Administrator"}
      adminEmail={session.email}
      roleLabel={session.roleName || "Admin"}
      permissions={session.permissions}
    >
      {children}
    </AdminWorkspaceShell>
  );
}
