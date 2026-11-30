"use client";

import React from "react";
import { ShieldCheck, Edit2, Trash2, Users, Clock } from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { PermissionGroupedSummary } from "@/components/admin/PermissionMatrix";
import type { AdminRoleRow } from "@/components/admin/RoleFormDrawer";
import { formatDate } from "@/lib/utils";

interface RoleDetailDrawerProps {
  role: AdminRoleRow | null;
  canManage: boolean;
  onClose: () => void;
  onEdit: (role: AdminRoleRow) => void;
  onDelete: (role: AdminRoleRow) => void;
}

/** Slide-over drawer showing full RBAC role configuration & permissions (excluding internal DB ID). */
export default function RoleDetailDrawer({
  role,
  canManage,
  onClose,
  onEdit,
  onDelete,
}: RoleDetailDrawerProps) {
  return (
    <SlideOverDrawer
      isOpen={Boolean(role)}
      onClose={onClose}
      title="Role Details"
      subtitle={role?.name}
      icon={<ShieldCheck className="w-4 h-4" />}
      maxWidth="lg"
      footer={
        role ? (
          <div className="flex items-center justify-end gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
            {canManage && !role.isSystem && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(role);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Role</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(role);
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Role</span>
                </button>
              </>
            )}
          </div>
        ) : undefined
      }
    >
      {role && (
        <div className="p-6 space-y-5 text-sm">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">
                  {role.name}
                </h3>
                {role.description ? (
                  <p className="text-sm text-slate-600 mt-1">
                    {role.description}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 mt-1">
                    No description provided.
                  </p>
                )}
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 shrink-0">
                <Users className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {role.memberCount}{" "}
                  {role.memberCount === 1 ? "member" : "members"}
                </span>
              </span>
            </div>

            <div className="pt-3 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Role Slug</span>
                <span className="font-mono text-slate-700 font-medium">
                  {role.slug}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Created At</span>
                <span className="text-slate-700 font-semibold inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {formatDate(role.createdAt)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Updated At</span>
                <span className="text-slate-700 font-semibold">
                  {formatDate(role.updatedAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Assigned Permissions ({role.permissions.length})
            </h3>
            <PermissionGroupedSummary permissions={role.permissions} />
          </div>
        </div>
      )}
    </SlideOverDrawer>
  );
}

