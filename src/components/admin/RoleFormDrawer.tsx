"use client";

import React, { useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import {
  FormAlert,
  FormField,
  getInputClassName,
} from "@/components/ui/FormField";
import PermissionMatrix from "@/components/admin/PermissionMatrix";
import { fetchJsonWithTimeout } from "@/lib/fetch-utils";
import {
  isValidPermission,
  MANDATORY_ADMIN_PERMISSIONS,
  type PermissionKey,
} from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

export interface AdminRoleRow {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  permissions: string[];
  isSystem: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

interface RoleFormDrawerProps {
  isOpen: boolean;
  editingRole: AdminRoleRow | null;
  allowedPermissions?: readonly PermissionKey[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

/** Slide-over drawer for creating or editing an RBAC role & its permission set. */
export default function RoleFormDrawer({
  isOpen,
  editingRole,
  allowedPermissions,
  onClose,
  onSaved,
}: RoleFormDrawerProps) {
  const isEditMode = Boolean(editingRole);
  const [name, setName] = useState(editingRole?.name ?? "");
  const [description, setDescription] = useState(
    editingRole?.description ?? ""
  );
  const [permissions, setPermissions] = useState<PermissionKey[]>(() => {
    const initial = (editingRole?.permissions ?? []).filter(isValidPermission);
    return Array.from(
      new Set([...MANDATORY_ADMIN_PERMISSIONS, ...initial])
    );
  });
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setNameError("Role name must be at least 2 characters.");
      return;
    }

    setNameError(undefined);
    setSaving(true);
    try {
      const url = isEditMode
        ? `/api/admin/roles/${editingRole!.id}`
        : "/api/admin/roles";
      const method = isEditMode ? "PATCH" : "POST";

      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        error?: string;
        message?: string;
      }>(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          description: description.trim() || null,
          permissions,
        }),
      });
      if (!ok || !data.success) {
        throw new Error(data.error || "Failed to save role.");
      }

      await onSaved(
        data.message ||
          (isEditMode
            ? `Role "${trimmedName}" updated.`
            : `Role "${trimmedName}" created.`)
      );
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, "Failed to save role."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? "Edit Role & Permissions" : "Create New Role"}
      subtitle={
        isEditMode
          ? `Updating permissions for ${editingRole?.name}`
          : "Define a custom role with granular module permissions"
      }
      icon={<ShieldCheck className="w-4 h-4" />}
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
            form="role-form-drawer"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60 transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isEditMode ? "Save Role" : "Create Role"}</span>
          </button>
        </div>
      }
    >
      <form
        id="role-form-drawer"
        noValidate
        onSubmit={handleSubmit}
        className="p-6 space-y-5 text-sm"
      >
        {formError && <FormAlert message={formError} />}

        <FormField label="Role Name" requiredMark error={nameError}>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(undefined);
            }}
            placeholder="e.g. Catalog Manager, Support Lead, Finance Auditor"
            className={getInputClassName(Boolean(nameError))}
          />
        </FormField>

        <FormField label="Description (Optional)">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short summary of what this role manages..."
            className={getInputClassName(false)}
          />
        </FormField>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 block">
            Module Permissions
          </label>
          <PermissionMatrix
            selectedPermissions={permissions}
            onChange={setPermissions}
            allowedPermissions={allowedPermissions}
            disabled={saving}
          />
        </div>
      </form>
    </SlideOverDrawer>
  );
}

