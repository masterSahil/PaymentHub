"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { SortingState } from "@tanstack/react-table";
import {
  DEFAULT_ADMIN_PAGE_LIMIT,
  MAX_ADMIN_PAGE_LIMIT,
} from "@/lib/constants";

export interface TablePaginationState {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export function parsePositiveInt(raw: string | null, fallback: number): number {
  const n = Number.parseInt(raw || "", 10);
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

export type DateRangePreset = "all" | "last_week" | "last_month" | "custom";

export interface DateRangeValue {
  preset: DateRangePreset;
  startDate: string;
  endDate: string;
}

export function parseDateRangeFromParams(
  searchParams: URLSearchParams,
  prefix = ""
): DateRangeValue {
  const rangeKey = prefix ? `${prefix}DateRange` : "dateRange";
  const startKey = prefix ? `${prefix}StartDate` : "startDate";
  const endKey = prefix ? `${prefix}EndDate` : "endDate";

  const rawPreset = (searchParams.get(rangeKey) || "all").toLowerCase();
  const startDate = (searchParams.get(startKey) || "").trim();
  const endDate = (searchParams.get(endKey) || "").trim();

  if (
    rawPreset === "last_week" ||
    rawPreset === "last_month" ||
    rawPreset === "custom"
  ) {
    if (rawPreset === "custom" && !startDate && !endDate) {
      return { preset: "all", startDate: "", endDate: "" };
    }
    return {
      preset: rawPreset,
      startDate: rawPreset === "custom" ? startDate : "",
      endDate: rawPreset === "custom" ? endDate || startDate : "",
    };
  }
  return { preset: "all", startDate: "", endDate: "" };
}

export function appendDateRangeParams(
  params: URLSearchParams,
  dateRange: DateRangeValue,
  prefix = "",
  includeTzOffset = true
): void {
  if (dateRange.preset === "all") return;
  const rangeKey = prefix ? `${prefix}DateRange` : "dateRange";
  const startKey = prefix ? `${prefix}StartDate` : "startDate";
  const endKey = prefix ? `${prefix}EndDate` : "endDate";

  params.set(rangeKey, dateRange.preset);
  if (dateRange.preset === "custom" && dateRange.startDate) {
    params.set(startKey, dateRange.startDate);
    if (dateRange.endDate) {
      params.set(endKey, dateRange.endDate);
    }
  }
  if (includeTzOffset && typeof window !== "undefined") {
    params.set("tzOffset", String(new Date().getTimezoneOffset()));
  }
}

interface UseTableControlsOptions {
  initialPage?: number;
  initialLimit?: number;
  initialSearch?: string;
  initialSortBy?: string;
  initialSortDesc?: boolean;
  initialDateRange?: DateRangeValue;
  defaultSortBy?: string;
  emptySortingWhenDefault?: boolean;
  debounceMs?: number;
}

/**
 * Reusable table query state (pagination, debounced search, sorting, date filter, loading)
 * without coupling directly to URL routing so multi-table pages can share it too.
 */
export function useTableControls({
  initialPage = 1,
  initialLimit = DEFAULT_ADMIN_PAGE_LIMIT,
  initialSearch = "",
  initialSortBy = "createdAt",
  initialSortDesc = true,
  initialDateRange = { preset: "all", startDate: "", endDate: "" },
  defaultSortBy = "createdAt",
  emptySortingWhenDefault = false,
  debounceMs = 300,
}: UseTableControlsOptions = {}) {
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState(initialLimit);
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [dateRange, setDateRange] = useState<DateRangeValue>(initialDateRange);
  const [sorting, setSorting] = useState<SortingState>(
    emptySortingWhenDefault &&
      initialSortBy === defaultSortBy &&
      initialSortDesc
      ? []
      : [{ id: initialSortBy, desc: initialSortDesc }]
  );
  const [pagination, setPagination] = useState<TablePaginationState>({
    page: initialPage,
    limit: initialLimit,
    totalCount: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(trimmed);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch, debounceMs]);

  const activeSort = sorting[0];
  const sortBy = activeSort?.id || defaultSortBy;
  const sortOrder: "asc" | "desc" = activeSort
    ? activeSort.desc
      ? "desc"
      : "asc"
    : "desc";

  const onSortingChange = useCallback((next: SortingState) => {
    setLoading(true);
    setPage(1);
    setSorting(next);
  }, []);

  const onPageChange = useCallback((nextPage: number) => {
    setLoading(true);
    setPage(nextPage);
  }, []);

  const onLimitChange = useCallback((nextLimit: number) => {
    setLoading(true);
    setPage(1);
    setLimit(nextLimit);
  }, []);

  const onDateRangeChange = useCallback((next: DateRangeValue) => {
    setLoading(true);
    setPage(1);
    setDateRange(next);
  }, []);

  const triggerRefresh = useCallback(
    (onBeforeRefresh?: () => void) => {
      if (refreshing || loading) return;
      onBeforeRefresh?.();
      setRefreshing(true);
      setLoading(true);
      setRefreshKey((k) => k + 1);
    },
    [loading, refreshing]
  );

  const applyPagination = useCallback(
    (next: TablePaginationState, syncPageState = true) => {
      setPagination(next);
      if (syncPageState) {
        setPage((prev) => (prev !== next.page ? next.page : prev));
      }
    },
    []
  );

  return {
    page,
    setPage,
    limit,
    setLimit,
    search,
    setSearch,
    debouncedSearch,
    dateRange,
    setDateRange,
    onDateRangeChange,
    sorting,
    setSorting,
    sortBy,
    sortOrder,
    pagination,
    setPagination,
    applyPagination,
    loading,
    setLoading,
    refreshing,
    setRefreshing,
    refreshKey,
    triggerRefresh,
    onSortingChange,
    onPageChange,
    onLimitChange,
  };
}

interface UseAdminTableStateOptions {
  validSortKeys: ReadonlySet<string>;
  defaultSortBy?: string;
  defaultLimit?: number;
  extraParams?: Record<string, string>;
}

/**
 * Full table state + URL query-string persistence for single-table admin pages.
 */
export function useAdminTableState({
  validSortKeys,
  defaultSortBy = "createdAt",
  defaultLimit = DEFAULT_ADMIN_PAGE_LIMIT,
  extraParams,
}: UseAdminTableStateOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialPage = parsePositiveInt(searchParams.get("page"), 1);
  const initialLimit = Math.min(
    MAX_ADMIN_PAGE_LIMIT,
    parsePositiveInt(searchParams.get("limit"), defaultLimit)
  );
  const initialSearch = (searchParams.get("search") || "").trim();
  const rawSortBy = searchParams.get("sortBy") || "";
  const initialSortBy = validSortKeys.has(rawSortBy)
    ? rawSortBy
    : defaultSortBy;
  const initialSortDesc = searchParams.get("sortOrder") !== "asc";
  const initialDateRange = parseDateRangeFromParams(searchParams);

  const controls = useTableControls({
    initialPage,
    initialLimit,
    initialSearch,
    initialSortBy,
    initialSortDesc,
    initialDateRange,
    defaultSortBy,
  });

  const extraParamsKey = useMemo(
    () => JSON.stringify(extraParams ?? {}),
    [extraParams]
  );

  useEffect(() => {
    const next = new URLSearchParams();
    if (controls.page > 1) next.set("page", String(controls.page));
    if (controls.limit !== defaultLimit) {
      next.set("limit", String(controls.limit));
    }
    if (controls.debouncedSearch) {
      next.set("search", controls.debouncedSearch);
    }
    appendDateRangeParams(next, controls.dateRange, "", false);
    const parsedExtra = JSON.parse(extraParamsKey) as Record<string, string>;
    for (const [key, value] of Object.entries(parsedExtra)) {
      if (value) next.set(key, value);
    }
    if (controls.sortBy !== defaultSortBy || controls.sortOrder !== "desc") {
      next.set("sortBy", controls.sortBy);
      next.set("sortOrder", controls.sortOrder);
    }
    const nextStr = next.toString();
    const currStr = searchParams.toString();
    if (nextStr !== currStr) {
      router.replace(nextStr ? `${pathname}?${nextStr}` : pathname, {
        scroll: false,
      });
    }
  }, [
    controls.page,
    controls.limit,
    controls.debouncedSearch,
    controls.dateRange,
    controls.sortBy,
    controls.sortOrder,
    defaultLimit,
    defaultSortBy,
    extraParamsKey,
    pathname,
    router,
    searchParams,
  ]);

  return {
    ...controls,
    searchParams,
  };
}
