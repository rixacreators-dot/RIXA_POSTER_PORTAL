"use client";

import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { ActivityPanel } from "@/components/admin/activity-panel";
import { AiSettingsPanel } from "@/components/admin/ai-settings-panel";
import { BrandingPanel } from "@/components/admin/branding-panel";
import { HierarchyPanel } from "@/components/admin/hierarchy-panel";
import { StoragePanel } from "@/components/admin/storage-panel";
import { TemplatesPanel } from "@/components/admin/templates-panel";
import { UsersPanel } from "@/components/admin/users-panel";
import { PageHeader } from "@/components/shell/app-shell";
import { useSession } from "@/components/shell/session-provider";
import { Notice, Skeleton } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
import { canAccessAdmin, canManageOrganization } from "@/lib/auth/permissions";

type Tab = "organizations" | "users" | "branding" | "templates" | "ai" | "activity" | "storage";

export default function AdminPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Admin />
    </React.Suspense>
  );
}

function Admin() {
  const { user, activeOrgId, activeOrg } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const isOrgAdmin = activeOrgId ? canManageOrganization(user, activeOrgId) : false;

  const items = (
    [
      { value: "organizations", label: "Organizations", show: user.isSuperAdmin || isOrgAdmin },
      { value: "users", label: "Users & roles", show: user.isSuperAdmin || isOrgAdmin },
      { value: "branding", label: "Branding", show: isOrgAdmin },
      { value: "templates", label: "Templates & themes", show: true },
      { value: "ai", label: "AI & generation", show: user.isSuperAdmin || isOrgAdmin },
      { value: "activity", label: "Activity", show: user.isSuperAdmin || isOrgAdmin },
      { value: "storage", label: "Storage", show: isOrgAdmin },
    ] as { value: Tab; label: string; show: boolean }[]
  ).filter((i) => i.show);

  const requested = sp.get("tab") as Tab | null;
  const tab: Tab = items.some((i) => i.value === requested) ? requested! : items[0]?.value ?? "templates";

  if (!canAccessAdmin(user)) return <Notice tone="warning">You don&apos;t have access to administration.</Notice>;

  return (
    <>
      <PageHeader eyebrow="Administration" title={activeOrg?.name ?? "Platform"} description="Manage the institutional hierarchy, people, branding, design system and AI providers." />
      <Tabs className="mb-6 overflow-x-auto" value={tab} onChange={(v) => router.replace(`/admin?tab=${v}`, { scroll: false })} items={items.map(({ value, label }) => ({ value, label }))} />
      {tab === "organizations" && <HierarchyPanel />}
      {tab === "users" && <UsersPanel />}
      {tab === "branding" && <BrandingPanel />}
      {tab === "templates" && <TemplatesPanel />}
      {tab === "ai" && <AiSettingsPanel />}
      {tab === "activity" && <ActivityPanel />}
      {tab === "storage" && <StoragePanel />}
    </>
  );
}
