"use client";

import React, { useMemo, useState } from "react";
import { UserPlus, Loader2, ShieldCheck } from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import FilterSelect from "@/components/ui/FilterSelect";
import Switch from "@/components/ui/Switch";
import PasswordInput from "@/components/ui/PasswordInput";
import {
  FormAlert,
  FormField,
  getInputClassName,
} from "@/components/ui/FormField";
import PermissionMatrix, {
  PermissionGroupedSummary,
} from "@/components/admin/PermissionMatrix";
import type { AdminRoleRow } from "@/components/admin/RoleFormDrawer";
import { fetchJsonWithTimeout } from "@/lib/fetch-utils";
import {
  MANDATORY_ADMIN_PERMISSIONS,
  type PermissionKey,
} from "@/lib/permissions";
import { getErrorMessage, isValidEmail } from "@/lib/utils";

export interface TeamMemberRow {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string | null;
  roleName: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  effectivePermissions: PermissionKey[];
  createdAt: string;
  updatedAt: string;
}

interface TeamMemberFormDrawerProps {
  isOpen: boolean;
  editingMember: TeamMemberRow | null;
  roles: AdminRoleRow[];
  currentUserId?: string;
  allowedPermissions?: readonly PermissionKey[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

/**
 * Slide-over drawer for creating or updating an admin team member.
 * Supports assigning Dashboard Only (default), an existing Role, or creating a new Role inline.
 */
export default function TeamMemberFormDrawer({
  isOpen,
  editingMember,
  roles,
  currentUserId,
  allowedPermissions,
  onClose,
  onSaved,
}: TeamMemberFormDrawerProps) {
  const isEditMode = Boolean(editingMember);
  const isSuperAdminTarget = Boolean(editingMember?.isSuperAdmin);
  const isSelf = Boolean(editingMember && editingMember.id === currentUserId);

  const [name, setName] = useState(editingMember?.name ?? "");
  const [email, setEmail] = useState(editingMember?.email ?? "");
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(editingMember?.isActive ?? true);

  const [roleMode, setRoleMode] = useState<"default" | "existing" | "create">(
    () => {
      if (editingMember?.roleId) return "existing";
      return "default";
    }
  );
  const [selectedRoleId, setSelectedRoleId] = useState(
    editingMember?.roleId ?? roles[0]?.id ?? ""
  );
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDescription, setNewRoleDescription] = useState("");
  const [newRolePermissions, setNewRolePermissions] = useState<PermissionKey[]>(
    [...MANDATORY_ADMIN_PERMISSIONS]
  );

  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    roleId?: string;
    newRoleName?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const selectedExistingRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextErrors: {
      name?: string;
      email?: string;
      password?: string;
      roleId?: string;
      newRoleName?: string;
    } = {};

    if (name.trim().length < 2) {
      nextErrors.name = "Full name must be at least 2 characters.";
    }
    if (!isValidEmail(email)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!isEditMode && password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    } else if (isEditMode && password.length > 0 && password.length < 6) {
      nextErrors.password = "New password must be at least 6 characters.";
    }

    if (!isSuperAdminTarget) {
      if (roleMode === "existing" && !selectedRoleId) {
        nextErrors.roleId = "Please select a role or switch to Dashboard Only.";
      }
      if (roleMode === "create" && newRoleName.trim().length < 2) {
        nextErrors.newRoleName = "Role name must be at least 2 characters.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        isActive,
      };
      if (password) {
        payload.password = password;
      }
      if (!isSuperAdminTarget) {
        payload.roleMode = roleMode;
        if (roleMode === "existing") {
          payload.roleId = selectedRoleId;
        } else if (roleMode === "create") {
          payload.newRole = {
            name: newRoleName.trim(),
            description: newRoleDescription.trim() || null,
            permissions: newRolePermissions,
          };
        }
      }

      const url = isEditMode
        ? `/api/admin/team/${editingMember!.id}`
        : "/api/admin/team";
      const method = isEditMode ? "PATCH" : "POST";

      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        error?: string;
        message?: string;
      }>(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!ok || !data.success) {
        throw new Error(data.error || "Failed to save team member.");
      }

      await onSaved(
        data.message ||
          (isEditMode
            ? `Updated ${name.trim()}.`
            : `Created admin user ${name.trim()}.`)
      );
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, "Failed to save team member."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? "Edit Admin Team Member" : "Create Admin User"}
      subtitle={
        isEditMode
          ? `Manage access and role for ${editingMember?.email}`
          : "Provision a new admin account with Dashboard + Settings defaults"
      }
      icon={<UserPlus className="w-4 h-4" />}
      maxWidth="lg"
      disabledClose={saving}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="team-member-form"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60 transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isEditMode ? "Save Changes" : "Create Admin User"}</span>
          </button>
        </div>
      }
    >
      <form
        id="team-member-form"
        noValidate
        onSubmit={handleSubmit}
        className="p-6 space-y-5 text-sm"
      >
        {formError && <FormAlert message={formError} />}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Full Name" requiredMark error={fieldErrors.name}>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((p) => ({ ...p, name: undefined }));
                }
              }}
              placeholder="e.g. Aarav Patel"
              className={getInputClassName(Boolean(fieldErrors.name))}
            />
          </FormField>

          <FormField
            label="Email Address"
            requiredMark
            error={fieldErrors.email}
          >
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((p) => ({ ...p, email: undefined }));
                }
              }}
              placeholder="aarav@company.com"
              className={getInputClassName(Boolean(fieldErrors.email))}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <FormField
            label={isEditMode ? "New Password (Optional)" : "Password"}
            requiredMark={!isEditMode}
            error={fieldErrors.password}
            hint={
              isEditMode
                ? "Leave blank to keep current password."
                : "Minimum 6 characters."
            }
          >
            <PasswordInput
              value={password}
              autoComplete="new-password"
              hasError={Boolean(fieldErrors.password)}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((p) => ({ ...p, password: undefined }));
                }
              }}
              placeholder={isEditMode ? "Enter new password..." : "Create password"}
            />
          </FormField>

          <FormField label="Account Status">
            <div className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3">
              <span
                className={`text-sm font-medium ${
                  isActive ? "text-slate-800" : "text-slate-500"
                }`}
              >
                {isActive ? "Active (Can sign in)" : "Inactive (Suspended)"}
              </span>
              <Switch
                ariaLabel="Team member active status"
                checked={isActive}
                disabled={saving || isSuperAdminTarget || isSelf}
                onChange={setIsActive}
              />
            </div>
          </FormField>
        </div>

        {/* Role & Permissions Section */}
        <div className="pt-2 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Role &amp; Access Scope
            </h3>
          </div>

          {isSuperAdminTarget ? (
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 space-y-1">
              <p className="font-bold">Primary Super Administrator</p>
              <p>
                Super Admin accounts retain full access across all modules and cannot be downgraded.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      key: "default",
                      title: "Dashboard Only",
                      desc: "Default mandatory access",
                    },
                    {
                      key: "existing",
                      title: "Assign Existing Role",
                      desc: `${roles.length} saved ${
                        roles.length === 1 ? "role" : "roles"
                      }`,
                    },
                    {
                      key: "create",
                      title: "Create New Role",
                      desc: "Custom name & permissions",
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setRoleMode(opt.key);
                      setFieldErrors((p) => ({
                        ...p,
                        roleId: undefined,
                        newRoleName: undefined,
                      }));
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                      roleMode === opt.key
                        ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>

              {roleMode === "default" && (
                <div className="space-y-2.5">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                    New admin will only have mandatory access to{" "}
                    <strong className="text-slate-900">Dashboard</strong> and{" "}
                    <strong className="text-slate-900">
                      Settings &amp; Profile
                    </strong>
                    . You can assign a custom role anytime later.
                  </div>
                  <PermissionGroupedSummary
                    permissions={MANDATORY_ADMIN_PERMISSIONS}
                  />
                </div>
              )}

              {roleMode === "existing" && (
                <div className="space-y-3">
                  <FormField
                    label="Select Role"
                    requiredMark
                    error={fieldErrors.roleId}
                  >
                    {roles.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                        No custom roles exist yet. Switch to{" "}
                        <strong>Create New Role</strong> to define one now, or use{" "}
                        <strong>Dashboard Only</strong>.
                      </div>
                    ) : (
                      <FilterSelect
                        ariaLabel="Select existing role"
                        value={selectedRoleId}
                        fullWidth
                        onChange={(val) => {
                          setSelectedRoleId(val);
                          if (fieldErrors.roleId) {
                            setFieldErrors((p) => ({ ...p, roleId: undefined }));
                          }
                        }}
                        options={roles.map((r) => ({
                          value: r.id,
                          label: `${r.name} (${r.permissions.length} permissions)`,
                        }))}
                      />
                    )}
                  </FormField>

                  {selectedExistingRole && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-500">
                        Role Permissions Preview
                      </div>
                      <PermissionGroupedSummary
                        permissions={selectedExistingRole.permissions}
                      />
                    </div>
                  )}
                </div>
              )}

              {roleMode === "create" && (
                <div className="space-y-4 p-4 rounded-2xl bg-slate-50/70 border border-slate-200/90">
                  <FormField
                    label="New Role Name"
                    requiredMark
                    error={fieldErrors.newRoleName}
                  >
                    <input
                      type="text"
                      value={newRoleName}
                      onChange={(e) => {
                        setNewRoleName(e.target.value);
                        if (fieldErrors.newRoleName) {
                          setFieldErrors((p) => ({
                            ...p,
                            newRoleName: undefined,
                          }));
                        }
                      }}
                      placeholder="e.g. Manager, Catalog Editor, Refund Reviewer"
                      className={getInputClassName(
                        Boolean(fieldErrors.newRoleName)
                      )}
                    />
                  </FormField>

                  <FormField label="Role Description (Optional)">
                    <input
                      type="text"
                      value={newRoleDescription}
                      onChange={(e) => setNewRoleDescription(e.target.value)}
                      placeholder="Describe responsibilities for this role..."
                      className={getInputClassName(false)}
                    />
                  </FormField>

                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
                      Select Role Permissions
                    </label>
                    <PermissionMatrix
                      selectedPermissions={newRolePermissions}
                      onChange={setNewRolePermissions}
                      allowedPermissions={allowedPermissions}
                      disabled={saving}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </form>
    </SlideOverDrawer>
  );
}

