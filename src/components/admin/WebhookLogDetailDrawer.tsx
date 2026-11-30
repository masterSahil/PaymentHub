"use client";

import React from "react";
import { Webhook, Clock, Code2 } from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import CopyButton from "@/components/ui/CopyButton";
import { formatDate } from "@/lib/utils";

export interface WebhookLogDetailRecord {
  id: string;
  event: string;
  orderId?: string | null;
  chargeId?: string | null;
  status?: string;
  payload?: unknown;
  createdAt: string;
}

interface WebhookLogDetailDrawerProps {
  log: WebhookLogDetailRecord | null;
  onClose: () => void;
}

/**
 * Slide-over drawer displaying webhook event details & payload (excluding internal table ID).
 */
export default function WebhookLogDetailDrawer({
  log,
  onClose,
}: WebhookLogDetailDrawerProps) {
  return (
    <SlideOverDrawer
      isOpen={Boolean(log)}
      onClose={onClose}
      title="Webhook Event Details"
      subtitle={log?.event}
      icon={<Webhook className="w-4 h-4" />}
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
      {log && (
        <div className="p-6 space-y-5 text-sm">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs text-slate-400 block">Event Type</span>
                <span className="font-mono font-bold text-slate-900 text-base break-all">
                  {log.event}
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold capitalize">
                {log.status || "processed"}
              </span>
            </div>

            <div className="pt-2.5 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Received At</span>
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {formatDate(log.createdAt)}
                </span>
              </div>
              {log.orderId && (
                <div>
                  <span className="text-slate-400 block">Gateway Order ID</span>
                  <div className="inline-flex items-center gap-1 mt-0.5 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {log.orderId}
                    </span>
                    <CopyButton value={log.orderId} label="Gateway Order ID" />
                  </div>
                </div>
              )}
              {log.chargeId && (
                <div>
                  <span className="text-slate-400 block">
                    Gateway Payment / Charge ID
                  </span>
                  <div className="inline-flex items-center gap-1 mt-0.5 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {log.chargeId}
                    </span>
                    <CopyButton value={log.chargeId} label="Charge ID" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {log.payload !== undefined && log.payload !== null && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Webhook Payload</span>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto max-h-96 leading-relaxed">
                {JSON.stringify(log.payload, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </SlideOverDrawer>
  );
}

