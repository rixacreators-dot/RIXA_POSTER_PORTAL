"use client";

import { Activity, CheckCircle2, Clock, Download, Heart, ImageIcon, Images, Search, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { BarList, ColumnChart } from "@/components/dashboard/charts";
import { PosterPreview } from "@/components/poster/poster-preview";
import { PageHeader } from "@/components/shell/app-shell";
import { useSession } from "@/components/shell/session-provider";
import { StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import type { DashboardStats } from "@/modules/analytics/dashboard";
import { STATUS_LABELS, type PosterStatus } from "@/types/database";
import { timeAgo } from "@/utils/cn";

type RecentList = { items: { id: string; title: string; status: string; updated_at: string; cover: { id: string; thumbnail_url: string | null; width: number; height: number } | null; content: { person_name: string } | null }[] };
type Templates = { templates: { id: string; name: string; description: string | null; theme_key: string; layout_key: string }[] };

const ACTION_LABELS: Record<string, string> = {
  "poster.generation_started": "started generating",
  "poster.generated": "generated concepts for",
  "poster.submitted": "submitted for review",
  "poster.review_started": "started reviewing",
  "poster.approved": "approved",
  "poster.rejected": "requested changes on",
  "poster.published": "published",
  "poster.updated": "updated",
  "poster.deleted": "deleted",
  "design.edited": "edited a design",
  "design.downloaded": "downloaded a design",
};

const monthFmt = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });

export default function DashboardPage() {
  return (
    <React.Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Dashboard />
    </React.Suspense>
  );
}

function Dashboard() {
  const { user, activeOrgId, activeOrg, organizations } = useSession();
  const router = useRouter();
  const denied = useSearchParams().get("denied");
  const [q, setQ] = React.useState("");
  const orgParam = activeOrgId ? `organizationId=${activeOrgId}` : "";
  const stats = useApi<DashboardStats>(`/api/analytics/dashboard?${orgParam}`, [activeOrgId]);
  const recent = useApi<RecentList>(`/api/posters?pageSize=6&${orgParam}`, [activeOrgId]);
  const templates = useApi<Templates>("/api/templates");

  const s = stats.data;
  const monthly = (s?.monthly ?? []).map((m) => {
    const d = new Date(`${m.month}-01T00:00:00Z`);
    return { label: monthFmt.format(d), short: shortFmt.format(d), value: m.designs };
  });

  return (
    <>
      <PageHeader
        eyebrow={activeOrg?.name ?? "Welcome"}
        title={`Hello, ${user.fullName.split(" ")[0]}`}
        description="Every achievement deserves a unique design. Here's what's happening across your posters."
        actions={
          <>
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(`/gallery?q=${encodeURIComponent(q)}`);
              }}
              className="relative"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <Input aria-label="Search posters" placeholder="Search posters…" value={q} onChange={(e) => setQ(e.target.value)} className="w-56 pl-9" />
            </form>
            <Link href="/create-poster" className={buttonVariants()}><Wand2 /> Create poster</Link>
          </>
        }
      />

      {denied && <Notice tone="warning" className="mb-6">You don&apos;t have access to the administration area.</Notice>}
      {organizations.length === 0 && (
        <Notice tone="info" title="You're not part of an organization yet" className="mb-6">
          Ask your university administrator to invite you{user.isSuperAdmin ? ", or create the first organization in Administration → Organizations." : "."}
        </Notice>
      )}

      {stats.error ? (
        <ErrorState message={stats.error} onRetry={stats.reload} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={Images} label="Posters" value={s?.totals.projects} hint={s ? `${s.totals.designs} concepts designed` : undefined} href="/gallery" />
          <StatCard icon={Clock} label="Awaiting review" value={s?.totals.pending} hint="Submitted or under review" href="/gallery?status=submitted" />
          <StatCard icon={CheckCircle2} label="Approved" value={s?.totals.approved} hint="Approved or published" href="/gallery?status=approved" />
          <StatCard icon={Download} label="Downloads" value={s?.totals.downloads} hint={s ? `${s.totals.generations} generations this year` : undefined} />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Concepts designed per month" description="Last 12 months" />
          <CardBody>{s ? <ColumnChart data={monthly} valueLabel="concepts" /> : <Skeleton className="h-56 w-full" />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Posters by status" />
          <CardBody>
            {s ? (
              Object.keys(s.statusBreakdown).length ? (
                <BarList data={(Object.keys(STATUS_LABELS) as PosterStatus[]).filter((k) => s.statusBreakdown[k]).map((k) => ({ label: STATUS_LABELS[k], value: s.statusBreakdown[k] }))} valueLabel="posters" />
              ) : (
                <EmptyState title="No posters yet" description="Create your first poster to see it here." />
              )
            ) : (
              <Skeleton className="h-48 w-full" />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Recent posters" action={<Link href="/gallery" className="text-sm font-semibold text-royal-600 hover:underline">View all</Link>} />
          <CardBody>
            {recent.loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] w-full" />)}</div>
            ) : recent.error ? (
              <ErrorState message={recent.error} onRetry={recent.reload} />
            ) : recent.data?.items.length ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {recent.data.items.map((p) => (
                  <Link key={p.id} href={`/gallery/${p.id}`} className="group overflow-hidden rounded-xl border border-border bg-surface transition hover:-translate-y-0.5 hover:shadow-lift">
                    {p.cover ? (
                      <PosterPreview designId={p.cover.id} thumbnailUrl={p.cover.thumbnail_url} width={p.cover.width} height={p.cover.height} alt={p.title} />
                    ) : (
                      <div className="grid aspect-[4/5] place-items-center bg-background text-subtle"><ImageIcon className="h-6 w-6" /></div>
                    )}
                    <div className="space-y-1 p-3">
                      <p className="truncate text-sm font-semibold">{p.title}</p>
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={p.status} />
                        <span className="text-[11px] text-subtle">{timeAgo(p.updated_at)}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState icon={Sparkles} title="No posters yet" description="Turn an achievement into a professional poster in under a minute." action={<Link href="/create-poster" className={buttonVariants({ size: "sm" })}><Wand2 /> Create poster</Link>} />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent activity" />
          <CardBody>
            {!s ? (
              <Skeleton className="h-64 w-full" />
            ) : s.recentActivity.length === 0 ? (
              <EmptyState icon={Activity} title="No activity yet" />
            ) : (
              <ol className="space-y-4">
                {s.recentActivity.map((a) => (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-royal-500" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-foreground">
                        <span className="font-semibold">{a.actor}</span> {ACTION_LABELS[a.action] ?? a.action.replace(/[._]/g, " ")}
                        {typeof a.metadata?.title === "string" ? <> &ldquo;{a.metadata.title}&rdquo;</> : null}
                      </p>
                      <p className="text-xs text-subtle">{timeAgo(a.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Posters by department" description="Top 10 · count of approved alongside" />
          <CardBody>
            {s ? (
              s.departments.length ? <BarList data={s.departments.map((d) => ({ label: d.name, value: d.count, hint: `${d.approved} approved` }))} valueLabel="posters" /> : <EmptyState title="No data yet" />
            ) : (
              <Skeleton className="h-48 w-full" />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Favourite designs" action={<Link href="/gallery?favorites=1" className="text-sm font-semibold text-royal-600 hover:underline">All</Link>} />
          <CardBody>
            {!s ? (
              <Skeleton className="h-48 w-full" />
            ) : s.favorites.length ? (
              <div className="grid grid-cols-3 gap-3">
                {s.favorites.slice(0, 6).map((f) => (
                  <Link key={f.id} href={`/poster-editor/${f.id}`} className="overflow-hidden rounded-lg border border-border transition hover:shadow-lift" aria-label={`Open ${f.name}`}>
                    <PosterPreview designId={f.id} thumbnailUrl={f.thumbnail_url} width={f.width} height={f.height} alt={f.name} />
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState icon={Heart} title="No favourites yet" description="Tap the heart in the editor to keep designs here." />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Start from a template" />
          <CardBody>
            {templates.loading ? (
              <Skeleton className="h-48 w-full" />
            ) : templates.data?.templates.length ? (
              <ul className="space-y-2">
                {templates.data.templates.slice(0, 6).map((t) => (
                  <li key={t.id}>
                    <Link href={`/create-poster?template=${t.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-sm transition hover:border-royal-400 hover:bg-royal-100/40">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{t.name}</span>
                        {t.description && <span className="block truncate text-xs text-subtle">{t.description}</span>}
                      </span>
                      <Wand2 className="h-4 w-4 shrink-0 text-royal-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No templates yet" description="Administrators and designers can save templates from Administration → Templates." />
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function StatCard({ icon: Icon, label, value, hint, href }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number | undefined; hint?: string; href?: string }) {
  const body = (
    <Card className="h-full p-5 transition hover:shadow-lift">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-royal-100 text-royal-600"><Icon className="h-[18px] w-[18px]" /></span>
      </div>
      {value === undefined ? <Skeleton className="mt-3 h-9 w-20" /> : <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value.toLocaleString()}</p>}
      {hint && <p className="mt-1 text-xs text-subtle">{hint}</p>}
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
