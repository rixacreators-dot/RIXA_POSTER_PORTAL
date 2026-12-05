"use client";

import { Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { BarList } from "@/components/dashboard/charts";
import { useSession } from "@/components/shell/session-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api/client";
import { formatBytes } from "@/utils/cn";

type Asset = { id: string; kind: string; public_url: string; mime_type: string; size_bytes: number; original_name: string | null; created_at: string };
type Response = { byKind: Record<string, { count: number; bytes: number }>; totalBytes: number; totalFiles: number; recent: Asset[] };

export function StoragePanel() {
  const { activeOrgId } = useSession();
  const [kind, setKind] = React.useState("");
  const { data, error, loading, reload } = useApi<Response>(activeOrgId ? `/api/admin/storage?organizationId=${activeOrgId}${kind ? `&kind=${kind}` : ""}` : null, [activeOrgId, kind]);
  const [del, setDel] = React.useState<Asset | null>(null);
  const [busy, setBusy] = React.useState(false);

  const remove = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await api(`/api/admin/storage?id=${del.id}`, { method: "DELETE" });
      toast.success("File deleted");
      setDel(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  if (!data) return null;

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Card>
        <CardHeader title="Storage used" description={`${data.totalFiles.toLocaleString()} files`} />
        <CardBody>
          <p className="mb-5 font-display text-3xl font-bold tabular-nums">{formatBytes(data.totalBytes)}</p>
          {Object.keys(data.byKind).length ? (
            <BarList data={Object.entries(data.byKind).sort((a, b) => b[1].bytes - a[1].bytes).map(([k, v]) => ({ label: k, value: Math.round(v.bytes / 1024), hint: `${v.count} files` }))} valueLabel="KB" />
          ) : <p className="text-sm text-muted">No files yet.</p>}
        </CardBody>
      </Card>
      <Card className="xl:col-span-2">
        <CardHeader
          title="Recent files"
          action={
            <Select aria-label="Filter by kind" value={kind} onChange={(e) => setKind(e.target.value)} className="h-9 w-auto">
              <option value="">All kinds</option>
              {["person", "achievement", "event", "supporting", "logo", "background", "artwork", "thumbnail"].map((k) => <option key={k} value={k}>{k}</option>)}
            </Select>
          }
        />
        <CardBody>
          {data.recent.length === 0 ? <EmptyState title="No files" /> : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {data.recent.map((a) => (
                <li key={a.id} className="group overflow-hidden rounded-xl border border-border">
                  <div className="checkerboard relative aspect-square">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.public_url} alt={a.original_name ?? a.kind} loading="lazy" className="h-full w-full object-contain" />
                    <button onClick={() => setDel(a)} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-lg bg-white/90 text-rose-600 opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100" aria-label={`Delete ${a.original_name ?? "file"}`}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2 text-[11px]">
                    <Badge>{a.kind}</Badge>
                    <span className="tabular-nums text-subtle">{formatBytes(a.size_bytes)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy} danger title="Delete this file?" description="Posters that reference it will show a missing image. This cannot be undone." confirmLabel="Delete" />
    </div>
  );
}
