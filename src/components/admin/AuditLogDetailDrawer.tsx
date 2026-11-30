"use client";

import React from "react";
import {
  ScrollText,
  Clock,
  Monitor,
  User as UserIcon,
  FileText,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import CopyButton from "@/components/ui/CopyButton";
import {
  AUDIT_CATEGORY_BADGE_CLASS,
  AUDIT_STATUS_BADGE_CLASS,
  AUDIT_STATUS_DESCRIPTIONS,
  extractAuditMetadataView,
  formatAuditIpLabel,
  formatAuditRoleLabel,
  formatAuditUserAgentSummary,
  getAuditActionInfo,
  type AuditLogRow,
} from "@/lib/audit-presenter";
import { formatDate } from "@/lib/utils";

interface AuditLogDetailDrawerProps {
  log: AuditLogRow | null;
  onClose: () => void;
}

export default function AuditLogDetailDrawer({
  log,
  onClose,
}: AuditLogDetailDrawerProps) {
  const actionInfo = log ? getAuditActionInfo(log.action) : null;
  const { changeRows, detailRows } = extractAuditMetadataView(log?.metadata);

  return (
    <SlideOverDrawer
      isOpen={Boolean(log)}
      onClose={onClose}
      title="Audit Event Details"
      subtitle={actionInfo ? actionInfo.title : ""}
      icon={<ScrollText className="w-4 h-4" />}
      maxWidth="lg"
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      }
    >
      {log && actionInfo && (
        <div className="p-6 space-y-5 text-sm">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border capitalize ${
                    AUDIT_CATEGORY_BADGE_CLASS[log.category] ||
                    AUDIT_CATEGORY_BADGE_CLASS.system
                  }`}
                >
                  {log.category}
                </span>
                <span className="text-sm font-bold text-slate-900">
                  {actionInfo.title}
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border capitalize ${
                  AUDIT_STATUS_BADGE_CLASS[log.status] ||
                  AUDIT_STATUS_BADGE_CLASS.success
                }`}
              >
                {log.status}
              </span>
            </div>
            <p className="text-sm font-medium text-slate-800 leading-relaxed">
              {log.summary}
            </p>
            <p className="text-xs text-slate-500">{actionInfo.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-blue-600" />
                <span>Performed By</span>
              </div>
              <div className="font-semibold text-slate-900">
                {log.actorName || "Automated System"}
              </div>
              <div className="text-xs text-slate-600">
                {formatAuditRoleLabel(log.actorRole)}
              </div>
              {log.actorEmail && (
                <div className="inline-flex items-center gap-1 max-w-full">
                  <span className="text-xs text-slate-500 truncate">
                    {log.actorEmail}
                  </span>
                  <CopyButton value={log.actorEmail} label="Email address" />
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span>Date &amp; Outcome</span>
              </div>
              <div className="font-semibold text-slate-900">
                {formatDate(log.createdAt)}
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {AUDIT_STATUS_DESCRIPTIONS[log.status] ||
                    "Recorded in audit trail"}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>Affected Record</span>
              </div>
              <div className="font-semibold text-slate-900">
                {log.entityLabel || log.entityType}
              </div>
              <div className="text-xs text-slate-500">
                Record Type: {log.entityType}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-blue-600" />
                <span>Device &amp; Network</span>
              </div>
              <div className="font-semibold text-slate-900">
                {formatAuditUserAgentSummary(log.userAgent)}
              </div>
              <div className="text-xs text-slate-500">
                Source: {formatAuditIpLabel(log.ipAddress)}
              </div>
            </div>
          </div>

          {changeRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Changes Made
              </div>
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {changeRows.map((change) => (
                  <div
                    key={change.label}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <span className="text-xs font-semibold text-slate-600">
                      {change.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 line-through">
                        {change.from}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold">
                        {change.to}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {detailRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Event Details
              </div>
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {detailRows.map((detail) => (
                  <div
                    key={detail.label}
                    className="px-4 py-3 flex items-start justify-between gap-4"
                  >
                    <span className="text-xs font-medium text-slate-500 shrink-0">
                      {detail.label}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 text-right break-words">
                      {detail.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </SlideOverDrawer>
  );
}

