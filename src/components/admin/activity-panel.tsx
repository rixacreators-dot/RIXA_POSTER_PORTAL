"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { useSession } from "@/components/shell/session-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";

type Row = { id: string; action: string; entity_type: string; entity_id: string | null; created_at: string; actor: string; metadata: Record<string, unknown> };

const dt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function ActivityPanel() {
  const { activeOrgId } = useSession();
  const [page, setPage] = React.useState(1);
  const [action, setAction] = React.useState("");
  const qs = new URLSearchParams({ page: String(page) });
  if (activeOrgId) qs.set("organizationId", activeOrgId);
  if (action) qs.set("action", action);
  const { data, error, loading, reload } = useApi<{ items: Row[]; total: number; pageSize: number }>(`/api/admin/activity?${qs}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <Select aria-label="Filter by action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="w-auto">
          <option value="">All actions</option>
          <option value="poster">Posters</option>
          <option value="design">Designs</option>
          <option value="user">Users</option>
          <option value="organization">Organizations</option>
          <option value="ai_settings">AI settings</option>
          <option value="template">Templates</option>
          <option value="theme">Themes</option>
        </Select>
        {data && <span className="text-sm text-muted">{data.total.toLocaleString()} events</span>}
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : (
        <Card className="overflow-x-auto">
          {loading ? <div className="space-y-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div> : !data?.items.length ? <EmptyState title="No activity" className="py-12" /> : (
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-subtle">
                <tr><th className="px-4 py-3 font-semibold">When</th><th className="px-4 py-3 font-semibold">Who</th><th className="px-4 py-3 font-semibold">Action</th><th className="px-4 py-3 font-semibold">Details</th></tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted">{dt.format(new Date(r.created_at))}</td>
                    <td className="px-4 py-2.5 font-medium">{r.actor}</td>
                    <td className="px-4 py-2.5"><code className="rounded bg-background px-1.5 py-0.5 text-xs">{r.action}</code></td>
                    <td className="max-w-md truncate px-4 py-2.5 text-xs text-muted">{Object.entries(r.metadata ?? {}).slice(0, 4).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /> Previous</Button>
          <span className="text-sm text-muted">Page {page} of {pages}</span>
          <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next <ChevronRight /></Button>
        </div>
      )}
    </>
  );
}
