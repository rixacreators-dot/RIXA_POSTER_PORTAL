"use client";

import * as React from "react";
import type { SessionUser } from "@/lib/auth/permissions";
import type { Organization } from "@/types/database";

type SessionContextValue = {
  user: SessionUser;
  organizations: Organization[];
  activeOrgId: string | null;
  setActiveOrgId: (id: string) => void;
  activeOrg: Organization | null;
};

const SessionContext = React.createContext<SessionContextValue | null>(null);
const STORAGE_KEY = "cc.activeOrg";

export function SessionProvider({ user, organizations, defaultOrgId, children }: { user: SessionUser; organizations: Organization[]; defaultOrgId: string | null; children: React.ReactNode }) {
  const [activeOrgId, setActive] = React.useState<string | null>(defaultOrgId ?? organizations[0]?.id ?? null);

  React.useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && organizations.some((o) => o.id === stored)) setActive(stored);
  }, [organizations]);

  const setActiveOrgId = React.useCallback((id: string) => {
    setActive(id);
    window.localStorage.setItem(STORAGE_KEY, id);
  }, []);

  const value = React.useMemo(
    () => ({ user, organizations, activeOrgId, setActiveOrgId, activeOrg: organizations.find((o) => o.id === activeOrgId) ?? null }),
    [user, organizations, activeOrgId, setActiveOrgId],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const ctx = React.use(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
