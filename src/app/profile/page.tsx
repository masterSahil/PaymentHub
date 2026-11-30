"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import AccountProfileForm from "@/components/AccountProfileForm";
import { CardSkeleton } from "@/components/Skeletons";
import { FormAlert } from "@/components/ui/FormField";
import { isAdminPortalUser } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";
import { Loader2, LogOut } from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const toast = useToast();

  const [draftName, setDraftName] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const isAdmin = Boolean(user && isAdminPortalUser(user));

  useEffect(() => {
    if (!authLoading && isAdmin) {
      router.replace("/admin/settings");
    }
  }, [authLoading, isAdmin, router]);

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      toast.info("Signed out", "You have been logged out.");
      router.push("/login");
      router.refresh();
    } catch (err: unknown) {
      const errText = getErrorMessage(err, "Failed to log out.");
      setLogoutError(errText);
      toast.error("Logout failed", errText);
      setLoggingOut(false);
    }
  };

  if (authLoading || isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <CardSkeleton />
      </div>
    );
  }

  const displayName = draftName ?? user?.name ?? "";

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="rounded-2xl bg-white border border-slate-200 p-8 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-6 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-lg">
              {displayName ? displayName.charAt(0).toUpperCase() : "U"}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                Account Settings
              </h1>
              <p className="text-sm text-slate-500">
                Update your username and security password
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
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
          <div className="mb-5">
            <FormAlert
              type="error"
              message={logoutError}
              onDismiss={() => setLogoutError(null)}
            />
          </div>
        )}

        <AccountProfileForm
          errorBackPath="/profile"
          onNameChange={setDraftName}
        />
      </div>
    </div>
  );
}
