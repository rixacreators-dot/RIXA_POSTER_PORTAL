import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PosterLayer } from "@/types/poster";
import type { PosterLayerRow } from "@/types/database";

export type PosterListFilters = {
  organizationId?: string | null;
  schoolId?: string | null;
  departmentId?: string | null;
  status?: string | null;
  q?: string | null;
  from?: string | null;
  to?: string | null;
  mine?: boolean;
  userId?: string;
  favorites?: boolean;
  page?: number;
  pageSize?: number;
};

const LIST_COLUMNS =
  "id, title, status, category, created_at, updated_at, organization_id, school_id, department_id, created_by, selected_design_id, is_official, format, organization:organizations(name), school:schools(name), department:departments(name), content:poster_content(person_name, achievement_title)";

export async function listPosters(supabase: SupabaseClient, f: PosterListFilters) {
  const pageSize = Math.min(48, Math.max(1, f.pageSize ?? 24));
  const page = Math.max(1, f.page ?? 1);
  let query = supabase.from("poster_projects").select(LIST_COLUMNS, { count: "exact" }).order("updated_at", { ascending: false });

  if (f.organizationId) query = query.eq("organization_id", f.organizationId);
  if (f.schoolId) query = query.eq("school_id", f.schoolId);
  if (f.departmentId) query = query.eq("department_id", f.departmentId);
  if (f.status) query = query.eq("status", f.status);
  if (f.mine && f.userId) query = query.eq("created_by", f.userId);
  if (f.from) query = query.gte("created_at", `${f.from}T00:00:00Z`);
  if (f.to) query = query.lte("created_at", `${f.to}T23:59:59Z`);
  if (f.q) {
    const term = f.q.replace(/[%,()]/g, " ").trim().slice(0, 80);
    if (term) query = query.ilike("title", `%${term}%`);
  }

  if (f.favorites && f.userId) {
    const { data: favs } = await supabase.from("favorites").select("design:poster_designs(project_id)").eq("user_id", f.userId);
    const ids = [...new Set((favs ?? []).map((r) => (r.design as unknown as { project_id: string } | null)?.project_id).filter(Boolean))] as string[];
    if (ids.length === 0) return { items: [], total: 0, page, pageSize };
    query = query.in("id", ids);
  }

  const { data, count, error } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw error;
  const projects = data ?? [];

  // cover design per project: the selected design, else concept 0
  const ids = projects.map((p) => p.id);
  const covers = new Map<string, { id: string; thumbnail_url: string | null; width: number; height: number }>();
  if (ids.length) {
    const { data: designs } = await supabase
      .from("poster_designs")
      .select("id, project_id, thumbnail_url, width, height, concept_index")
      .in("project_id", ids)
      .order("concept_index", { ascending: true });
    for (const p of projects) {
      const list = (designs ?? []).filter((d) => d.project_id === p.id);
      const cover = list.find((d) => d.id === p.selected_design_id) ?? list[0];
      if (cover) covers.set(p.id, cover);
    }
  }
  return { items: projects.map((p) => ({ ...p, cover: covers.get(p.id) ?? null })), total: count ?? 0, page, pageSize };
}

export function rowsToLayers(rows: PosterLayerRow[]): PosterLayer[] {
  return [...rows]
    .sort((a, b) => a.layer_order - b.layer_order)
    .map((r) => ({ id: r.id, type: r.type, name: r.name, role: (r.role ?? undefined) as PosterLayer["role"], locked: r.locked, props: r.props }) as PosterLayer);
}

export async function getPosterDetail(supabase: SupabaseClient, id: string) {
  const { data: project, error } = await supabase
    .from("poster_projects")
    .select("*, organization:organizations(id, name, approval_required, branding_locked), school:schools(name), department:departments(name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!project) return null;
  const [content, designs, generation, approvals, comments] = await Promise.all([
    supabase.from("poster_content").select("*").eq("project_id", id).maybeSingle(),
    supabase.from("poster_designs").select("id, name, concept_index, width, height, thumbnail_url, artwork_source, design_spec, version, download_count, created_at, generation_id").eq("project_id", id).order("created_at", { ascending: false }).order("concept_index"),
    supabase.from("poster_generations").select("*").eq("project_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("approval_requests").select("*").eq("project_id", id).order("created_at", { ascending: false }),
    supabase.from("approval_comments").select("*").eq("project_id", id).order("created_at", { ascending: true }),
  ]);
  const authorIds = [...new Set([project.created_by, ...(comments.data ?? []).map((c) => c.author_id), ...(approvals.data ?? []).flatMap((a) => [a.requested_by, a.reviewer_id]).filter(Boolean)])];
  const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", authorIds);
  return {
    project,
    content: content.data,
    designs: designs.data ?? [],
    latestGeneration: generation.data,
    approvals: approvals.data ?? [],
    comments: comments.data ?? [],
    people: Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name || p.email || "User"])),
  };
}
