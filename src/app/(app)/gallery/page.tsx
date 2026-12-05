"use client";

import { ChevronLeft, ChevronRight, Heart, ImageIcon, Search, Star, Wand2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { PosterPreview } from "@/components/poster/poster-preview";
import { PageHeader } from "@/components/shell/app-shell";
import { useSession } from "@/components/shell/session-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { STATUS_LABELS } from "@/types/database";
import { cn, timeAgo } from "@/utils/cn";

type Item = {
  id: string; title: string; status: string; updated_at: string; is_official: boolean; organization_id: string;
  school: { name: string } | null; department: { name: string } | null; content: { person_name: string; achievement_title: string } | null;
  cover: { id: string; thumbnail_url: string | null; width: number; height: number } | null;
};
type ListResponse = { items: Item[]; total: number; page: number; pageSize: number };
type Named = { id: string; name: string };

export default function GalleryPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Gallery />
    </React.Suspense>
  );
}

function Gallery() {
  const { activeOrgId } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const get = (k: string) => sp.get(k) ?? "";
  const [q, setQ] = React.useState(get("q"));

  const setParams = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!("page" in patch)) next.delete("page");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [sp, router, pathname],
  );

  // debounce search into the URL
  React.useEffect(() => {
    const t = setTimeout(() => {
      if (q !== get("q")) setParams({ q: q || null });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const orgId = activeOrgId ?? "";
  const schoolId = get("schoolId");
  const schools = useApi<Named[]>(orgId ? `/api/schools?organizationId=${orgId}` : null, [orgId]);
  const departments = useApi<Named[]>(schoolId ? `/api/departments?schoolId=${schoolId}` : null, [schoolId]);

  const query = new URLSearchParams();
  if (orgId) query.set("organizationId", orgId);
  for (const k of ["schoolId", "departmentId", "status", "q", "from", "to", "mine", "favorites", "page"]) if (get(k)) query.set(k, get(k));
  query.set("pageSize", "24");
  const list = useApi<ListResponse>(`/api/posters?${query.toString()}`);

  const page = list.data?.page ?? 1;
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const hasFilters = ["schoolId", "departmentId", "status", "q", "from", "to", "mine", "favorites"].some((k) => get(k));

  return (
    <>
      <PageHeader eyebrow="Library" title="Poster gallery" description="Every poster your role allows you to see, with its concepts, approvals and history." actions={<Link href="/create-poster" className={buttonVariants()}><Wand2 /> Create poster</Link>} />

      {/* filters: one row above the content they scope */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Search by title" placeholder="Search by title…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="School" value={schoolId} onChange={(e) => setParams({ schoolId: e.target.value || null, departmentId: null })} className="w-auto min-w-40">
          <option value="">All schools</option>
          {(schools.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select aria-label="Department" value={get("departmentId")} onChange={(e) => setParams({ departmentId: e.target.value || null })} disabled={!schoolId} className="w-auto min-w-40">
          <option value="">All departments</option>
          {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select aria-label="Status" value={get("status")} onChange={(e) => setParams({ status: e.target.value || null })} className="w-auto">
          <option value="">Any status</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Input type="date" aria-label="Created from" value={get("from")} onChange={(e) => setParams({ from: e.target.value || null })} className="w-auto" />
        <Input type="date" aria-label="Created to" value={get("to")} onChange={(e) => setParams({ to: e.target.value || null })} className="w-auto" />
        <ToggleChip on={get("mine") === "1"} onClick={() => setParams({ mine: get("mine") === "1" ? null : "1" })}>Mine</ToggleChip>
        <ToggleChip on={get("favorites") === "1"} onClick={() => setParams({ favorites: get("favorites") === "1" ? null : "1" })}><Heart className="h-3.5 w-3.5" /> Favourites</ToggleChip>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => { setQ(""); router.replace(pathname); }}><X /> Clear</Button>
        )}
      </div>

      {list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <Grid>{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] w-full rounded-2xl" />)}</Grid>
      ) : list.data?.items.length ? (
        <>
          <p className="mb-3 text-sm text-muted">{list.data.total.toLocaleString()} poster{list.data.total === 1 ? "" : "s"}</p>
          <Grid className={cn(list.loading && "opacity-60")}>
            {list.data.items.map((p) => (
              <Link key={p.id} href={`/gallery/${p.id}`} className="group overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
                <div className="relative">
                  {p.cover ? (
                    <PosterPreview designId={p.cover.id} thumbnailUrl={p.cover.thumbnail_url} width={p.cover.width} height={p.cover.height} alt={p.title} />
                  ) : (
                    <div className="grid aspect-[4/5] place-items-center bg-background text-subtle"><ImageIcon className="h-7 w-7" /></div>
                  )}
                  {p.is_official && <Badge tone="dark" className="absolute left-3 top-3"><Star className="h-3 w-3" /> Official</Badge>}
                </div>
                <div className="space-y-1.5 p-4">
                  <p className="truncate font-semibold">{p.title}</p>
                  <p className="truncate text-xs text-muted">{p.content?.person_name}{p.department ? ` · ${p.department.name}` : p.school ? ` · ${p.school.name}` : ""}</p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <StatusBadge status={p.status} />
                    <span className="text-[11px] text-subtle">{timeAgo(p.updated_at)}</span>
                  </div>
                </div>
              </Link>
            ))}
          </Grid>
          {pages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}><ChevronLeft /> Previous</Button>
              <span className="text-sm tabular-nums text-muted">Page {page} of {pages}</span>
              <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })}>Next <ChevronRight /></Button>
            </nav>
          )}
        </>
      ) : (
        <EmptyState icon={ImageIcon} title={hasFilters ? "No posters match these filters" : "No posters yet"} description={hasFilters ? "Try widening the filters." : "Create your first achievement poster."} action={!hasFilters ? <Link href="/create-poster" className={buttonVariants({ size: "sm" })}><Wand2 /> Create poster</Link> : undefined} />
      )}
    </>
  );
}

function Grid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", className)}>{children}</div>;
}

function ToggleChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn("inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition", on ? "border-royal-500 bg-royal-100 text-royal-700" : "border-border bg-surface text-muted hover:text-foreground")}>
      {children}
    </button>
  );
}
