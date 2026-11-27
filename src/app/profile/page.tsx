"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { CardSkeleton } from "@/components/Skeletons";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import { getErrorMessage } from "@/lib/utils";
import { User, Key, Loader2, LogOut } from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const { setUser, refreshAuth } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    currentPassword?: string;
    newPassword?: string;
  }>({});
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.user) {
          setName(data.user.name);
          setEmail(data.user.email);
        }
      })
      .catch((err) => console.error("[Profile Auth Fetch Error]", err))
      .finally(() => setLoading(false));
  }, []);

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
      nextErrors.currentPassword = "Enter your current password to set a new one.";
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

    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile.");
      }

      setMessage({ text: data.message || "Profile updated successfully!", type: "success" });
      setCurrentPassword("");
      setNewPassword("");
      await refreshAuth();
    } catch (err: unknown) {
      setMessage({ text: getErrorMessage(err, "Failed to update profile."), type: "error" });
    } finally {
      setUpdating(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        throw new Error("Failed to log out.");
      }
      setUser(null);
      router.push("/login");
      router.refresh();
    } catch (err: unknown) {
      setMessage({
        text: getErrorMessage(err, "Failed to log out."),
        type: "error",
      });
      setLoggingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="rounded-2xl bg-white border border-slate-200 p-8 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-6 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-lg">
              {name ? name.charAt(0).toUpperCase() : "U"}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Account Settings</h1>
              <p className="text-sm text-slate-500">Update your username and security password</p>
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

        {message && (
          <div className="mb-5">
            <FormAlert type={message.type} message={message.text} />
          </div>
        )}

        <form noValidate onSubmit={handleUpdate} className="space-y-4 text-sm">
          <FormField label="Email Address (Account Identifier)">
            <input
              type="text"
              disabled
              value={email}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
            />
          </FormField>

          <FormField label="Username / Name" requiredMark error={fieldErrors.name}>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                className={getInputClassName(Boolean(fieldErrors.name), "pl-9")}
              />
            </div>
          </FormField>

          {/* Password Change Section */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Key className="w-4 h-4 text-blue-600" />
              Change Password (Optional)
            </h3>

            <FormField
              label="Current Password"
              error={fieldErrors.currentPassword}
            >
              <input
                type="password"
                value={currentPassword}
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
                className={getInputClassName(Boolean(fieldErrors.currentPassword))}
              />
            </FormField>

            <FormField
              label="New Password (min 6 characters)"
              error={fieldErrors.newPassword}
            >
              <input
                type="password"
                value={newPassword}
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
                className={getInputClassName(Boolean(fieldErrors.newPassword))}
              />
            </FormField>
          </div>

          <button
            type="submit"
            disabled={updating}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {updating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
