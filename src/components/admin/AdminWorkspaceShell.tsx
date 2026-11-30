"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { AdminNotificationProvider } from "@/context/AdminNotificationContext";
import {
  getRequiredPermissionForPath,
  hasPermission,
  type PermissionKey,
} from "@/lib/permissions";

interface AdminWorkspaceShellProps {
  adminName: string;
  adminEmail: string;
  roleLabel: string;
  permissions: PermissionKey[];
  children: React.ReactNode;
}

export default function AdminWorkspaceShell({
  adminName,
  adminEmail,
  roleLabel,
  permissions,
  children,
}: AdminWorkspaceShellProps) {
  const pathname = usePathname();
  const requiredPermission = getRequiredPermissionForPath(pathname);
  const isAuthorizedForRoute = hasPermission(permissions, requiredPermission);

  return (
    <AdminNotificationProvider permissions={permissions}>
      <div className="flex h-screen overflow-hidden bg-[#f4f6fa] text-slate-900">
        <AdminSidebar permissions={permissions} />
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <AdminTopbar
            adminName={adminName}
            adminEmail={adminEmail}
            roleLabel={roleLabel}
            permissions={permissions}
          />
          <div
            data-scroll-lock-target="true"
            className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6"
          >
            <div className="w-full max-w-[1440px] mx-auto">
              {isAuthorizedForRoute ? (
                children
              ) : (
                <div className="max-w-md mx-auto my-16 bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <h1 className="text-lg font-bold text-slate-900">
                    Access Restricted
                  </h1>
                  <p className="text-sm text-slate-500">
                    Your assigned role ({roleLabel}) does not have permission to view this module.
                  </p>
                  <Link
                    href="/admin"
                    className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                  >
                    Return to Dashboard
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminNotificationProvider>
  );
}

