"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Key, Loader2, User } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  FormAlert,
  FormField,
  getInputClassName,
} from "@/components/ui/FormField";
import PasswordInput from "@/components/ui/PasswordInput";
import CopyButton from "@/components/ui/CopyButton";
import { buildErrorPageUrl, getErrorMessage } from "@/lib/utils";

interface AccountProfileFormProps {
  errorBackPath: string;
  layout?: "stacked" | "grid";
  submitFullWidth?: boolean;
  formId?: string;
  hideSubmitButton?: boolean;
  onSavingChange?: (saving: boolean) => void;
  onNameChange?: (name: string) => void;
}

/**
 * Shared profile & password update form used by both customer /profile
 * and administrator /admin/settings.
 */
export default function AccountProfileForm({
  errorBackPath,
  layout = "stacked",
  submitFullWidth = true,
  formId,
  hideSubmitButton = false,
  onSavingChange,
  onNameChange,
}: AccountProfileFormProps) {
  const router = useRouter();
  const { user, refreshAuth } = useAuth();
  const toast = useToast();

  const [editedName, setEditedName] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [updating, setUpdating] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    currentPassword?: string;
    newPassword?: string;
  }>({});
  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const name = editedName ?? user?.name ?? "";
  const email = user?.email ?? "";

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const nextErrors: {
      name?: string;
      currentPassword?: string;
      newPassword?: string;
    } = {};

    if (name.trim().length < 2) {
      nextErrors.name = "Please enter your name (at least 2 characters).";
    }
    if (newPassword && !currentPassword) {
      nextErrors.currentPassword =
        "Enter your current password to set a new one.";
    }
    if (newPassword && newPassword.length < 6) {
      nextErrors.newPassword = "New password must be at least 6 characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setUpdating(true);
    onSavingChange?.(true);

    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });

      const data = await res.json();
      if (res.status === 401) {
        await refreshAuth();
        return;
      }
      if (res.status >= 500) {
        const errMessage = getErrorMessage(
          data.error,
          "Unable to update profile right now due to a server error."
        );
        toast.error("Service error", errMessage);
        router.push(
          buildErrorPageUrl({
            status: res.status,
            title: "Profile Update Unavailable",
            message: errMessage,
            back: errorBackPath,
          })
        );
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile.");
      }

      const successText = data.message || "Profile updated successfully!";
      setMessage({ text: successText, type: "success" });
      toast.success("Profile updated", successText);
      setEditedName(null);
      onNameChange?.(data.user?.name ?? name.trim());
      setCurrentPassword("");
      setNewPassword("");
      await refreshAuth();
      router.refresh();
    } catch (err: unknown) {
      const errText = getErrorMessage(err, "Failed to update profile.");
      setMessage({ text: errText, type: "error" });
      toast.error("Update failed", errText);
    } finally {
      setUpdating(false);
      onSavingChange?.(false);
    }
  };

  const identityGridClass =
    layout === "grid" ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : "space-y-4";
  const passwordGridClass =
    layout === "grid" ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : "space-y-3";

  return (
    <div className="space-y-5">
      {message && (
        <FormAlert
          type={message.type}
          message={message.text}
          onDismiss={() => setMessage(null)}
        />
      )}

      <form
        id={formId}
        noValidate
        onSubmit={handleUpdate}
        className="space-y-5 text-sm"
      >
        <div className={identityGridClass}>
          <FormField label="Email Address (Account Identifier)">
            <div className="relative">
              <input
                type="text"
                disabled
                value={email}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
              />
              {email && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                  <CopyButton value={email} label="Email address" />
                </div>
              )}
            </div>
          </FormField>

          <FormField
            label="Username / Name"
            requiredMark
            error={fieldErrors.name}
          >
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setEditedName(next);
                  onNameChange?.(next);
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                className={getInputClassName(Boolean(fieldErrors.name), "pl-9")}
              />
            </div>
          </FormField>
        </div>

        {/* Password Change Section */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Key className="w-4 h-4 text-blue-600" />
            <span>Change Password (Optional)</span>
          </h3>

          <div className={passwordGridClass}>
            <FormField
              label="Current Password"
              error={fieldErrors.currentPassword}
            >
              <PasswordInput
                value={currentPassword}
                autoComplete="current-password"
                hasError={Boolean(fieldErrors.currentPassword)}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (fieldErrors.currentPassword) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      currentPassword: undefined,
                    }));
                  }
                }}
                placeholder="Enter current password to verify"
              />
            </FormField>

            <FormField
              label="New Password (min 6 characters)"
              error={fieldErrors.newPassword}
            >
              <PasswordInput
                value={newPassword}
                autoComplete="new-password"
                hasError={Boolean(fieldErrors.newPassword)}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldErrors.newPassword) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      newPassword: undefined,
                    }));
                  }
                }}
                placeholder="Enter new strong password"
              />
            </FormField>
          </div>
        </div>

        {!hideSubmitButton && (
          <div className={submitFullWidth ? "" : "flex justify-end pt-1"}>
            <button
              type="submit"
              disabled={updating}
              className={`${
                submitFullWidth ? "w-full" : "px-5"
              } py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer`}
            >
              {updating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

