import "server-only";
import type { SessionUser } from "@/lib/auth/permissions";
import type { Sql } from "@/lib/db";

export type DashboardStats = {
  totals: { projects: number; designs: number; approved: number; pending: number; downloads: number; generations: number; costUsd: number };
  monthly: { month: string; generations: number; designs: number }[];
  departments: { name: string; count: number; approved: number }[];
  recentActivity: { id: string; action: string; entity_type: string; entity_id: string | null; created_at: string; actor: string; metadata: Record<string, unknown> }[];
  favorites: { id: string; name: string; project_id: string; thumbnail_url: string | null; width: number; height: number }[];
  statusBreakdown: Record<string, number>;
};

/** Dashboard metrics. Every count covers only posters the caller may view (public.can_view_project). */
export async function getDashboardStats(sql: Sql, user: SessionUser, organizationId?: string | null): Promise<DashboardStats> {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 11, 1);
  since.setUTCHours(0, 0, 0, 0);

  const org = (alias: string) => (organizationId ? sql`and ${sql(alias)}.organization_id = ${organizationId}` : sql``);
  const visible = sql`public.can_view_project(p.id, ${user.id})`;
  const reviewOrgs = [...new Set(user.roles.filter((r) => ["university_admin", "dean", "hod"].includes(r.role) && r.organization_id).map((r) => r.organization_id as string))];

  const [statusRows, deptRows, designTotals, genTotals, monthlyRows, activity, favorites] = await Promise.all([
    sql<{ status: string; n: number }[]>`
      select p.status::text as status, count(*)::int as n from poster_projects p where ${visible} ${org("p")} group by 1`,
    sql<{ name: string; count: number; approved: number }[]>`
      select coalesce(d.name, 'Unassigned') as name, count(*)::int as count,
             count(*) filter (where p.status in ('approved', 'published'))::int as approved
      from poster_projects p left join departments d on d.id = p.department_id
      where ${visible} ${org("p")} group by 1 order by 2 desc limit 10`,
    sql<{ designs: number; downloads: number }[]>`
      select count(*)::int as designs, coalesce(sum(x.download_count), 0)::int8 as downloads
      from poster_designs x join poster_projects p on p.id = x.project_id where ${visible} ${org("x")}`,
    sql<{ generations: number; cost: number }[]>`
      select count(*)::int as generations, coalesce(sum(g.cost_usd), 0)::float8 as cost
      from poster_generations g join poster_projects p on p.id = g.project_id
      where g.created_at >= ${since} and ${visible} ${org("g")}`,
    sql<{ month: string; kind: "generations" | "designs"; n: number }[]>`
      select to_char(date_trunc('month', g.created_at at time zone 'UTC'), 'YYYY-MM') as month, 'generations' as kind, count(*)::int as n
      from poster_generations g join poster_projects p on p.id = g.project_id
      where g.created_at >= ${since} and ${visible} ${org("g")} group by 1
      union all
      select to_char(date_trunc('month', x.created_at at time zone 'UTC'), 'YYYY-MM'), 'designs', count(*)::int
      from poster_designs x join poster_projects p on p.id = x.project_id
      where x.created_at >= ${since} and ${visible} ${org("x")} group by 1`,
    sql<DashboardStats["recentActivity"]>`
      select a.id, a.action, a.entity_type, a.entity_id, a.created_at, a.metadata,
             case when a.actor_id is null then 'System' else coalesce(nullif(u.full_name, ''), u.email, 'User') end as actor
      from activity_logs a left join users u on u.id = a.actor_id
      where true ${user.isSuperAdmin ? sql`` : sql`and (a.actor_id = ${user.id} or a.organization_id = any(${reviewOrgs}::uuid[]))`} ${org("a")}
      order by a.created_at desc limit 12`,
    sql<DashboardStats["favorites"]>`
      select d.id, d.name, d.project_id, d.thumbnail_url, d.width, d.height
      from favorites f join poster_designs d on d.id = f.design_id join poster_projects p on p.id = d.project_id
      where f.user_id = ${user.id} and ${visible}
      order by f.created_at desc limit 8`,
  ]);

  const statusBreakdown = Object.fromEntries(statusRows.map((r) => [r.status, r.n])) as Record<string, number>;
  const months: DashboardStats["monthly"] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(since);
    d.setUTCMonth(since.getUTCMonth() + i);
    months.push({ month: d.toISOString().slice(0, 7), generations: 0, designs: 0 });
  }
  for (const r of monthlyRows) {
    const m = months.find((x) => x.month === r.month);
    if (m) m[r.kind] += r.n;
  }

  return {
    totals: {
      projects: statusRows.reduce((s, r) => s + r.n, 0),
      designs: designTotals[0]?.designs ?? 0,
      approved: (statusBreakdown.approved ?? 0) + (statusBreakdown.published ?? 0),
      pending: (statusBreakdown.submitted ?? 0) + (statusBreakdown.under_review ?? 0),
      downloads: designTotals[0]?.downloads ?? 0,
      generations: genTotals[0]?.generations ?? 0,
      costUsd: genTotals[0]?.cost ?? 0,
    },
    monthly: months,
    departments: [...deptRows],
    recentActivity: [...activity].map((a) => ({ ...a, created_at: new Date(a.created_at).toISOString() })),
    favorites: [...favorites],
    statusBreakdown,
  };
}
