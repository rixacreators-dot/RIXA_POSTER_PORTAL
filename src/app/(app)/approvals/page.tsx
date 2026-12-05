"use client";

import { CheckCircle2, ImageIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { PosterPreview } from "@/components/poster/poster-preview";
import { PageHeader } from "@/components/shell/app-shell";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
import { useApi } from "@/hooks/use-api";
import { timeAgo } from "@/utils/cn";

type QueueItem = {
  id: string; title: string; status: string; updated_at: string; creator: string;
  organization: { name: string } | null; school: { name: string } | null; department: { name: string } | null;
  content: { person_name: string; achievement_title: string } | null;
  cover: { id: string; thumbnail_url: string | null; width: number; height: number } | null;
};

export default function ApprovalsPage() {
  const [tab, setTab] = React.useState<"open" | "decided">("open");
  const { data, error, loading, reload } = useApi<QueueItem[]>(`/api/approvals?status=${tab}`, [tab]);

  return (
    <>
      <PageHeader eyebrow="Review" title="Approvals" description="Posters from your school or department waiting for a decision. Oldest first." />
      <Tabs className="mb-6" value={tab} onChange={setTab} items={[{ value: "open", label: "Awaiting decision", count: tab === "open" ? data?.length : undefined }, { value: "decided", label: "Decided" }]} />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}</div>
      ) : !data?.length ? (
        <EmptyState icon={CheckCircle2} title={tab === "open" ? "You're all caught up" : "No decisions yet"} description={tab === "open" ? "New submissions in your scope will appear here." : undefined} />
      ) : (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={p.id}>
              <Link href={`/gallery/${p.id}`} className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-3 shadow-card transition hover:shadow-lift">
                <div className="w-20 shrink-0 overflow-hidden rounded-lg">
                  {p.cover ? <PosterPreview designId={p.cover.id} thumbnailUrl={p.cover.thumbnail_url} width={p.cover.width} height={p.cover.height} alt={p.title} /> : <div className="grid aspect-[4/5] place-items-center bg-background text-subtle"><ImageIcon className="h-5 w-5" /></div>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.title}</p>
                  <p className="truncate text-sm text-muted">{p.content?.person_name} · {p.content?.achievement_title}</p>
                  <p className="mt-1 truncate text-xs text-subtle">{[p.school?.name, p.department?.name].filter(Boolean).join(" · ") || p.organization?.name} · by {p.creator}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <StatusBadge status={p.status} />
                  <span className="text-xs text-subtle">{timeAgo(p.updated_at)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
