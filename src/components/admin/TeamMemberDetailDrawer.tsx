"use client";

import React from "react";
import { UserCog, Edit2, UserCheck, UserX, ShieldCheck, Clock } from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import CopyButton from "@/components/ui/CopyButton";
import { BooleanStatusBadge } from "@/components/ui/StatusBadge";
import { PermissionGroupedSummary } from "@/components/admin/PermissionMatrix";
import type { TeamMemberRow } from "@/components/admin/TeamMemberFormDrawer";
import { formatDate } from "@/lib/utils";

interface TeamMemberDetailDrawerProps {
  member: TeamMemberRow | null;
  canManage: boolean;
  currentUserId?: string;
  onClose: () => void;
  onEdit: (member: TeamMemberRow) => void;
  onToggleStatus: (member: TeamMemberRow) => void;
}

/** Slide-over drawer showing full details and effective module permissions for an admin member. */
export default function TeamMemberDetailDrawer({
  member,
  canManage,
  currentUserId,
  onClose,
  onEdit,
  onToggleStatus,
}: TeamMemberDetailDrawerProps) {
  const isSelf = Boolean(member && member.id === currentUserId);
  const canModify = canManage && Boolean(member) && !member?.isSuperAdmin;

  return (
    <SlideOverDrawer
      isOpen={Boolean(member)}
      onClose={onClose}
      title="Admin Member Details"
      subtitle={member?.email}
      icon={<UserCog className="w-4 h-4" />}
      maxWidth="lg"
      footer={
        member ? (
          <div className="flex items-center justify-end gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
            {canModify && !isSelf && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onToggleStatus(member);
                }}
                className={`px-4 py-2 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  member.isActive
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {member.isActive ? (
                  <UserX className="w-4 h-4" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
                <span>{member.isActive ? "Deactivate" : "Activate"}</span>
              </button>
            )}
            {canManage && (!member.isSuperAdmin || isSelf) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(member);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Member</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {member && (
        <div className="p-6 space-y-5 text-sm">
          {/* Summary Card */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-base font-bold text-slate-900 truncate">
                  {member.name}
                </p>
                <div className="inline-flex items-center gap-1 max-w-full">
                  <span className="text-sm text-slate-500 truncate">
                    {member.email}
                  </span>
                  <CopyButton value={member.email} label="Email address" />
                </div>
              </div>
              <BooleanStatusBadge active={member.isActive} />
            </div>

            <div className="pt-3 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Assigned Role</span>
                <span className="inline-flex items-center gap-1 mt-0.5 px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80 font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>{member.roleName}</span>
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Created At</span>
                <span className="text-slate-700 font-semibold inline-flex items-center gap-1 mt-0.5">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {formatDate(member.createdAt)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Last Updated</span>
                <span className="text-slate-700 font-semibold block mt-0.5">
                  {formatDate(member.updatedAt)}
                </span>
              </div>
            </div>
          </div>

          {/* Effective Permissions */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Effective Access Permissions ({member.effectivePermissions.length})
              </h3>
            </div>
            <PermissionGroupedSummary
              permissions={member.effectivePermissions}
            />
          </div>
        </div>
      )}
    </SlideOverDrawer>
  );
}

