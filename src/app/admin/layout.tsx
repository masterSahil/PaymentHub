import React from "react";
import AdminSidebar from "@/components/AdminSidebar";
import AdminTopbar from "@/components/AdminTopbar";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentUser();

  if (!session || session.role !== "admin") {
    redirect("/login");
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#f4f6fa] text-slate-900">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <AdminTopbar
          adminName={session.name || "Administrator"}
          adminEmail={session.email}
        />
        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6">
          <div className="w-full max-w-[1440px] mx-auto">{children}</div>
        </div>
      </div>
    </div>
  );
}
