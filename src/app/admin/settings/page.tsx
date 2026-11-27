"use client";

import React from "react";
import { Database, CreditCard } from "lucide-react";

export default function AdminSettingsPage() {
  return (
    <div className="space-y-6 w-full">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
          System Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Core store configuration and environment parameters
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 space-y-6 shadow-2xs">
        <div className="space-y-4">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            <span>Store Currency &amp; Tax Settings</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="font-semibold text-slate-700 block mb-1.5">
                Default Currency
              </label>
              <input
                type="text"
                disabled
                value="INR (Indian Rupee)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1.5">
                GST Rate
              </label>
              <input
                type="text"
                disabled
                value="18% (India Standard GST Rate)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-6 space-y-4">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-blue-600" />
            <span>Database Status</span>
          </h2>
          <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between text-sm text-emerald-800">
            <span className="font-medium">PostgreSQL Engine &amp; Prisma ORM:</span>
            <span className="font-bold">Active &amp; Connected</span>
          </div>
        </div>
      </div>
    </div>
  );
}

