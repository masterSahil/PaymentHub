"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  ShieldCheck,
  LogOut,
  Loader2,
  UserCog,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import AccountProfileForm from "@/components/AccountProfileForm";
import { FormAlert } from "@/components/ui/FormField";
import { AdminSettingsSkeleton } from "@/components/Skeletons";
import { getErrorMessage } from "@/lib/utils";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function AdminSettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const toast = useToast();

  const [draftName, setDraftName] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const displayName = draftName ?? user?.name ?? "Administrator";
  const roleLabel = user?.roleName || "Super Admin";

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      toast.info("Signed out", "Your admin session has ended.");
      router.push("/login");
      router.refresh();
    } catch (err: unknown) {
      const errText = getErrorMessage(err, "Failed to log out.");
      setLogoutError(errText);
      toast.error("Logout failed", errText);
      setLoggingOut(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
          System Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage your administrator account, security credentials, and store defaults
        </p>
      </div>

      {/* Unified Full-Width Settings Container */}
      <section
        id="profile"
        className="scroll-mt-6 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6"
      >
        {authLoading ? (
          <AdminSettingsSkeleton />
        ) : (
          <>
            {/* Top Full-Width Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center shrink-0">
                  {getInitials(displayName)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-1.5 truncate">
                      <UserCog className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate">Admin Profile &amp; Security</span>
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80 text-[11px] font-bold uppercase tracking-wider">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{roleLabel}</span>
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 truncate mt-0.5">
                    Update your display name, security password, and review core store defaults
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0 self-start sm:self-center"
              >
                {loggingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>{loggingOut ? "Logging out..." : "Log out"}</span>
              </button>
            </div>

            {logoutError && (
              <FormAlert
                type="error"
                message={logoutError}
                onDismiss={() => setLogoutError(null)}
              />
            )}

            {/* Side-by-Side Workspace Content */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Left: Profile & Password Form */}
              <div className="lg:col-span-7 min-w-0">
                <AccountProfileForm
                  formId="admin-profile-form"
                  errorBackPath="/admin/settings"
                  layout="grid"
                  hideSubmitButton
                  onSavingChange={setSavingProfile}
                  onNameChange={setDraftName}
                />
              </div>

              {/* Right: Store Currency & Tax Defaults */}
              <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-8 min-w-0 space-y-4 pt-5 border-t border-slate-100 lg:pt-0 lg:border-t-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <span>Store Currency &amp; Tax Settings</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Active billing currency and GST configuration applied across checkout and invoices.
                  </p>
                </div>

                <div className="space-y-4 text-sm">
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-slate-700 block">
                      Default Currency
                    </label>
                    <input
                      type="text"
                      disabled
                      value="INR (Indian Rupee)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-slate-700 block">
                      GST Rate
                    </label>
                    <input
                      type="text"
                      disabled
                      value="18% (India Standard GST Rate)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Unified Bottom Action Bar */}
            <div className="pt-5 border-t border-slate-100 flex items-center justify-end">
              <button
                type="submit"
                form="admin-profile-form"
                disabled={savingProfile}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Changes</span>
                )}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
