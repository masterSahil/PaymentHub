"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { PermissionKey } from "@/lib/permissions";

export interface AuthUser {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: "user" | "admin" | string;
  roleId?: string | null;
  roleName?: string | null;
  permissions?: PermissionKey[];
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const userRef = useRef<AuthUser | null>(null);
  const pathnameRef = useRef<string | null>(pathname);
  const requestIdRef = useRef(0);
  const lastVerifiedAtRef = useRef(0);
  const inFlightRef = useRef<{ id: number; promise: Promise<void> } | null>(
    null
  );

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const setUser: React.Dispatch<React.SetStateAction<AuthUser | null>> =
    useCallback((value) => {
      requestIdRef.current += 1;
      inFlightRef.current = null;
      setUserState((prev) => {
        const next = typeof value === "function" ? value(prev) : value;
        userRef.current = next;
        return next;
      });
    }, []);

  const refreshAuth = useCallback(async () => {
    if (inFlightRef.current) {
      return inFlightRef.current.promise;
    }

    const requestId = ++requestIdRef.current;
    const promise = (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) {
          throw new Error("Failed to verify session.");
        }
        const data = await res.json();
        if (requestId !== requestIdRef.current) return;

        const nextUser: AuthUser | null = data.user || null;
        userRef.current = nextUser;
        lastVerifiedAtRef.current = Date.now();
        setUserState(nextUser);

        if (!nextUser && data.reason === "deactivated") {
          const onDeactivatedLogin =
            pathnameRef.current === "/login" &&
            typeof window !== "undefined" &&
            window.location.search.includes("reason=deactivated");

          if (!onDeactivatedLogin) {
            router.replace("/login?reason=deactivated");
            router.refresh();
          }
        }
      } catch (err) {
        console.error("[AuthContext Fetch Error]", err);
        if (requestId === requestIdRef.current) {
          userRef.current = null;
          setUserState(null);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
        if (inFlightRef.current?.id === requestId) {
          inFlightRef.current = null;
        }
      }
    })();

    inFlightRef.current = { id: requestId, promise };
    return promise;
  }, [router]);

  // Verify session on mount and on every client route transition
  useEffect(() => {
    void refreshAuth();
  }, [pathname, refreshAuth]);

  // Re-verify active sessions when returning to this tab or window (throttled to avoid DevTools focus bursts)
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (!userRef.current) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      if (Date.now() - lastVerifiedAtRef.current < 3_000) {
        return;
      }
      void refreshAuth();
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (!res.ok) {
      throw new Error("Failed to log out.");
    }
    setUser(null);
  }, [setUser]);

  return (
    <AuthContext.Provider
      value={{ user, loading, setUser, refreshAuth, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

