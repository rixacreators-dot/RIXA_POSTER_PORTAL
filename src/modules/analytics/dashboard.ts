import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type DashboardStats = {
  totals: { projects: number; designs: number; approved: number; pending: number; downloads: number; generations: number; costUsd: number };
  monthly: { month: string; generations: number; designs: number }[];
  departments: { name: string; count: number; approved: number }[];
  recentActivity: { id: string; action: string; entity_type: string; entity_id: string | null; created_at: string; actor: string; metadata: Record<string, unknown> }[];
  favorites: { id: string; name: string; project_id: string; thumbnail_url: string | null; width: number; height: number }[];
  statusBreakdown: Record<string, number>;
};

/** Dashboard metrics, computed with the caller's RLS scope (they only count what they can see). */
export async function getDashboardStats(supabase: SupabaseClient, userId: string, organizationId?: string | null): Promise<DashboardStats> {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 11, 1);
  since.setUTCHours(0, 0, 0, 0);

  const scope = <T extends { eq: (c: string, v: string) => T }>(q: T) => (organizationId ? q.eq("organization_id", organizationId) : q);

  const [projects, designs, generations, activity, favs] = await Promise.all([
    scope(supabase.from("poster_projects").select("id, status, department:departments(name)").limit(5000)),
    scope(supabase.from("poster_designs").select("id, download_count, created_at").limit(20000)),
    scope(supabase.from("poster_generations").select("id, created_at, cost_usd").gte("created_at", since.toISOString()).limit(20000)),
    scope(supabase.from("activity_logs").select("id, action, entity_type, entity_id, created_at, actor_id, metadata").order("created_at", { ascending: false }).limit(12)),
    supabase.from("favorites").select("design:poster_designs(id, name, project_id, thumbnail_url, width, height)").eq("user_id", userId).order("created_at", { ascending: false }).limit(8),
  ]);

  const projectRows = (projects.data ?? []) as unknown as { id: string; status: string; department: { name: string } | null }[];
  const designRows = designs.data ?? [];
  const generationRows = generations.data ?? [];

  const statusBreakdown: Record<string, number> = {};
  const deptMap = new Map<string, { count: number; approved: number }>();
  for (const p of projectRows) {
    statusBreakdown[p.status] = (statusBreakdown[p.status] ?? 0) + 1;
    const name = p.department?.name ?? "Unassigned";
    const entry = deptMap.get(name) ?? { count: 0, approved: 0 };
    entry.count += 1;
    if (p.status === "approved" || p.status === "published") entry.approved += 1;
    deptMap.set(name, entry);
  }

  const months: { month: string; generations: number; designs: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(since);
    d.setUTCMonth(since.getUTCMonth() + i);
    months.push({ month: d.toISOString().slice(0, 7), generations: 0, designs: 0 });
  }
  const bump = (iso: string, key: "generations" | "designs") => {
    const m = months.find((x) => x.month === iso.slice(0, 7));
    if (m) m[key] += 1;
  };
  generationRows.forEach((g) => bump(g.created_at, "generations"));
  designRows.forEach((d) => bump(d.created_at, "designs"));

  const activityRows = activity.data ?? [];
  const actorIds = [...new Set(activityRows.map((a) => a.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds) : { data: [] };
  const actorName = new Map((actors ?? []).map((a) => [a.id, a.full_name || a.email || "User"]));

  return {
    totals: {
      projects: projectRows.length,
      designs: designRows.length,
      approved: (statusBreakdown.approved ?? 0) + (statusBreakdown.published ?? 0),
      pending: (statusBreakdown.submitted ?? 0) + (statusBreakdown.under_review ?? 0),
      downloads: designRows.reduce((s, d) => s + (d.download_count ?? 0), 0),
      generations: generationRows.length,
      costUsd: generationRows.reduce((s, g) => s + Number(g.cost_usd ?? 0), 0),
    },
    monthly: months,
    departments: [...deptMap.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.count - a.count).slice(0, 10),
    recentActivity: activityRows.map((a) => ({ ...a, actor: a.actor_id ? actorName.get(a.actor_id) ?? "User" : "System" })),
    favorites: (favs.data ?? []).map((f) => f.design as unknown as DashboardStats["favorites"][number]).filter(Boolean),
    statusBreakdown,
  };
}
