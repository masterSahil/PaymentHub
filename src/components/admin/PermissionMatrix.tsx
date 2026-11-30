"use client";

import React from "react";
import { Lock, Check } from "lucide-react";
import {
  ALL_ADMIN_PERMISSIONS,
  isMandatoryPermission,
  MANDATORY_ADMIN_PERMISSIONS,
  PERMISSION_CATALOG,
  PERMISSION_LABELS,
  togglePermissionWithDependencies,
  type PermissionKey,
} from "@/lib/permissions";

interface PermissionMatrixProps {
  selectedPermissions: PermissionKey[];
  onChange: (next: PermissionKey[]) => void;
  allowedPermissions?: readonly PermissionKey[];
  disabled?: boolean;
}

/**
 * Interactive module-by-module RBAC permission selector.
 * Enforces mandatory defaults (Dashboard View, Settings View) and rational
 * View-before-Action dependencies automatically.
 */
export default function PermissionMatrix({
  selectedPermissions,
  onChange,
  allowedPermissions,
  disabled = false,
}: PermissionMatrixProps) {
  const selectedSet = new Set<PermissionKey>([
    ...MANDATORY_ADMIN_PERMISSIONS,
    ...selectedPermissions,
  ]);
  const allowedSet = allowedPermissions ? new Set(allowedPermissions) : null;

  const selectableAll = ALL_ADMIN_PERMISSIONS.filter(
    (p) => !allowedSet || allowedSet.has(p)
  );

  const handleToggle = (key: PermissionKey, nextChecked: boolean) => {
    if (disabled) return;
    if (isMandatoryPermission(key)) return;
    if (nextChecked && allowedSet && !allowedSet.has(key)) return;
    onChange(
      togglePermissionWithDependencies(selectedPermissions, key, nextChecked)
    );
  };

  const handleModuleSelectAll = (moduleKeys: PermissionKey[]) => {
    if (disabled) return;
    const next = new Set<PermissionKey>(selectedSet);
    for (const k of moduleKeys) {
      if (!allowedSet || allowedSet.has(k)) {
        next.add(k);
      }
    }
    onChange(Array.from(next));
  };

  const handleModuleClear = (moduleKeys: PermissionKey[]) => {
    if (disabled) return;
    let next: PermissionKey[] = Array.from(selectedSet);
    for (const k of moduleKeys) {
      if (!isMandatoryPermission(k)) {
        next = togglePermissionWithDependencies(next, k, false);
      }
    }
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {/* Top Quick Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
        <div className="text-xs text-slate-600">
          <span className="font-bold text-slate-900 tabular-nums">
            {selectedSet.size}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-slate-800 tabular-nums">
            {ALL_ADMIN_PERMISSIONS.length}
          </span>{" "}
          permissions selected
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onChange(
                Array.from(
                  new Set([
                    ...MANDATORY_ADMIN_PERMISSIONS,
                    ...selectableAll,
                  ])
                )
              )
            }
            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50 transition-colors"
          >
            Select All
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange([...MANDATORY_ADMIN_PERMISSIONS])}
            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer disabled:opacity-50 transition-colors"
          >
            Default Only
          </button>
        </div>
      </div>

      {/* Module Groups */}
      <div className="space-y-3">
        {PERMISSION_CATALOG.map((group) => {
          const groupKeys = group.permissions.map((p) => p.key);
          const hasOptionalInGroup = group.permissions.some(
            (p) => !p.mandatory
          );
          const allGroupSelected = group.permissions.every(
            (p) =>
              selectedSet.has(p.key) || (allowedSet && !allowedSet.has(p.key))
          );

          return (
            <div
              key={group.module}
              className="rounded-xl border border-slate-200/90 bg-white overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {group.module}
                </span>
                {hasOptionalInGroup && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      allGroupSelected
                        ? handleModuleClear(groupKeys)
                        : handleModuleSelectAll(groupKeys)
                    }
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                  >
                    {allGroupSelected ? "Clear module" : "Select all"}
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {group.permissions.map((perm) => {
                  const isMandatory = Boolean(perm.mandatory);
                  const isChecked = selectedSet.has(perm.key);
                  const isForbiddenByActor = Boolean(
                    allowedSet && !allowedSet.has(perm.key)
                  );
                  const isDisabled =
                    disabled || isMandatory || isForbiddenByActor;
                  const requiresLabels = (perm.requires ?? [])
                    .map((reqKey) => PERMISSION_LABELS[reqKey] || reqKey)
                    .join(", ");

                  return (
                    <label
                      key={perm.key}
                      className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                        isDisabled
                          ? "cursor-default bg-slate-50/40"
                          : "cursor-pointer hover:bg-slate-50/70"
                      }`}
                    >
                      <span className="relative mt-0.5 inline-flex items-center justify-center shrink-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={isDisabled}
                          onChange={(e) =>
                            handleToggle(perm.key, e.target.checked)
                          }
                          className="sr-only"
                        />
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors ${
                            isChecked
                              ? isMandatory
                                ? "bg-slate-700 border-slate-700 text-white"
                                : "bg-blue-600 border-blue-600 text-white"
                              : "bg-white border-slate-300 text-transparent"
                          } ${isDisabled && !isMandatory ? "opacity-50" : ""}`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {perm.label}
                          </span>
                          {isMandatory && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                              <Lock className="w-2.5 h-2.5" />
                              <span>Required</span>
                            </span>
                          )}
                          {requiresLabels && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/70 text-[11px] font-medium">
                              Requires {requiresLabels}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {perm.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Grouped read-only permissions summary used inside Role & Team Member detail drawers. */
export function PermissionGroupedSummary({
  permissions,
}: {
  permissions: readonly string[];
}) {
  const permSet = new Set(permissions);

  return (
    <div className="space-y-2.5">
      {PERMISSION_CATALOG.map((group) => {
        const activeItems = group.permissions.filter((p) =>
          permSet.has(p.key)
        );
        if (activeItems.length === 0) return null;

        return (
          <div
            key={group.module}
            className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2"
          >
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {group.module}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeItems.map((item) => (
                <span
                  key={item.key}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    item.mandatory
                      ? "bg-slate-100 text-slate-700 border-slate-200"
                      : "bg-blue-50 text-blue-700 border-blue-200/80"
                  }`}
                >
                  {item.mandatory && <Lock className="w-3 h-3 text-slate-500" />}
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

