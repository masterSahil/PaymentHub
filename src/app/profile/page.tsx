"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import AccountProfileForm from "@/components/AccountProfileForm";
import { CardSkeleton } from "@/components/Skeletons";
import { FormAlert, FormField } from "@/components/ui/FormField";
import PasswordInput from "@/components/ui/PasswordInput";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { isAdminPortalUser } from "@/lib/permissions";
import { buildErrorPageUrl, getErrorMessage } from "@/lib/utils";
import { AlertTriangle, Loader2, LogOut, Trash2, X } from "lucide-react";

interface DeleteAccountModalProps {
  isOpen: boolean;
  email: string;
  onClose: () => void;
  onDeleted: () => void;
  onUnauthorized: () => Promise<void>;
}

function DeleteAccountModalBody({
  email,
  onClose,
  onDeleted,
  onUnauthorized,
}: Omit<DeleteAccountModalProps, "isOpen">) {
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useBodyScrollLock(true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleting, onClose]);

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!password) {
      setPasswordError("Please enter your current password to confirm.");
      return;
    }

    setPasswordError(undefined);
    setDeleting(true);

    try {
      const res = await fetch("/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        onClose();
        await onUnauthorized();
        return;
      }

      if (res.status >= 500) {
        const errMessage = getErrorMessage(
          data.error,
          "Unable to delete your account right now due to a server error."
        );
        toast.error("Service error", errMessage);
        onClose();
        router.push(
          buildErrorPageUrl({
            status: res.status,
            title: "Account Deletion Unavailable",
            message: errMessage,
            back: "/profile",
          })
        );
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete account.");
      }

      onDeleted();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to delete account.");
      setSubmitError(msg);
      toast.error("Deletion failed", msg);
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overscroll-contain"
      onClick={() => {
        if (!deleting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="delete-account-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Delete My Account
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 break-all">
                {email}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            aria-label="Close delete account dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-rose-50/80 border border-rose-200/80 text-xs text-rose-800 leading-relaxed">
          This permanently deletes your account. You will be signed out immediately, will no longer be able to sign in or recover this account, and your email address will be released for new registrations.
        </div>

        {submitError && (
          <FormAlert
            type="error"
            message={submitError}
            onDismiss={() => setSubmitError(null)}
          />
        )}

        <form noValidate onSubmit={handleConfirmDelete} className="space-y-4">
          <FormField
            label="Current Password"
            requiredMark
            error={passwordError}
          >
            <PasswordInput
              value={password}
              autoComplete="current-password"
              hasError={Boolean(passwordError)}
              disabled={deleting}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(undefined);
              }}
              placeholder="Enter your password to confirm"
            />
          </FormField>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={deleting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
            >
              {deleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Permanently Delete</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteAccountModal({
  isOpen,
  email,
  onClose,
  onDeleted,
  onUnauthorized,
}: DeleteAccountModalProps) {
  if (!isOpen) return null;

  return (
    <DeleteAccountModalBody
      email={email}
      onClose={onClose}
      onDeleted={onDeleted}
      onUnauthorized={onUnauthorized}
    />
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, setUser, refreshAuth, logout } = useAuth();
  const toast = useToast();

  const [draftName, setDraftName] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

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

  const handleAccountDeleted = () => {
    setDeleteModalOpen(false);
    setUser(null);
    toast.success(
      "Account deleted",
      "Your account has been permanently deleted."
    );
    router.replace("/");
    router.refresh();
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
    <div className="max-w-xl mx-auto px-4 py-12 space-y-6">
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

      {user && (
        <div className="rounded-2xl bg-white border border-rose-200/80 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Delete My Account</span>
              </h2>
              <p className="text-sm text-slate-500">
                Permanently delete your account. This action cannot be undone and your account cannot be recovered.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Account</span>
            </button>
          </div>
        </div>
      )}

      <DeleteAccountModal
        isOpen={deleteModalOpen}
        email={user?.email ?? ""}
        onClose={() => setDeleteModalOpen(false)}
        onDeleted={handleAccountDeleted}
        onUnauthorized={refreshAuth}
      />
    </div>
  );
}
