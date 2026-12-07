import "server-only";
import type { Sql } from "@/lib/db";
import type { PosterLayer } from "@/types/poster";
import type { PosterLayerRow } from "@/types/database";

export type PosterListFilters = {
  userId: string;
  organizationId?: string | null;
  schoolId?: string | null;
  departmentId?: string | null;
  status?: string | null;
  q?: string | null;
  from?: string | null;
  to?: string | null;
  mine?: boolean;
  favorites?: boolean;
  page?: number;
  pageSize?: number;
};

/** Projects the user may see (visibility rule: SQL public.can_view_project), with filters and a cover design. */
export async function listPosters(sql: Sql, f: PosterListFilters) {
  const pageSize = Math.min(48, Math.max(1, Math.floor(f.pageSize ?? 24) || 24));
  const page = Math.max(1, Math.floor(f.page ?? 1) || 1);
  const term = f.q ? f.q.replace(/[%_\\]/g, " ").trim().slice(0, 80) : "";

  const where = sql`
    public.can_view_project(p.id, ${f.userId})
    ${f.organizationId ? sql`and p.organization_id = ${f.organizationId}` : sql``}
    ${f.schoolId ? sql`and p.school_id = ${f.schoolId}` : sql``}
    ${f.departmentId ? sql`and p.department_id = ${f.departmentId}` : sql``}
    ${f.status ? sql`and p.status = ${f.status}` : sql``}
    ${f.mine ? sql`and p.created_by = ${f.userId}` : sql``}
    ${f.from ? sql`and p.created_at >= ${f.from}::date` : sql``}
    ${f.to ? sql`and p.created_at < ${f.to}::date + 1` : sql``}
    ${term ? sql`and p.title ilike ${"%" + term + "%"}` : sql``}
    ${f.favorites ? sql`and exists (select 1 from favorites fv join poster_designs fd on fd.id = fv.design_id where fv.user_id = ${f.userId} and fd.project_id = p.id)` : sql``}`;

  const [{ total }] = await sql<{ total: number }[]>`select count(*)::int as total from poster_projects p where ${where}`;
  const items = await sql`
    select p.id, p.title, p.status, p.category, p.created_at, p.updated_at, p.organization_id, p.school_id, p.department_id,
           p.created_by, p.selected_design_id, p.is_official, p.format,
           json_build_object('name', o.name) as organization,
           case when s.id is null then null else json_build_object('name', s.name) end as school,
           case when d.id is null then null else json_build_object('name', d.name) end as department,
           case when c.id is null then null else json_build_object('person_name', coalesce(nullif(c.person_name, ''), concat_ws(' ', c.programme_title, c.programme_subtitle)), 'achievement_title', coalesce(nullif(c.achievement_title, ''), case when c.poster_type = 'admission' then 'Admissions' else c.poster_title end)) end as content,
           cover.cover
    from poster_projects p
    join organizations o on o.id = p.organization_id
    left join schools s on s.id = p.school_id
    left join departments d on d.id = p.department_id
    left join poster_content c on c.project_id = p.id
    left join lateral (
      select json_build_object('id', x.id, 'thumbnail_url', x.thumbnail_url, 'width', x.width, 'height', x.height) as cover
      from poster_designs x where x.project_id = p.id
      order by (x.id = p.selected_design_id) desc, x.created_at desc, x.concept_index
      limit 1
    ) cover on true
    where ${where}
    order by p.updated_at desc
    limit ${pageSize} offset ${(page - 1) * pageSize}`;
  return { items, total, page, pageSize };
}

export function rowsToLayers(rows: readonly PosterLayerRow[]): PosterLayer[] {
  return [...rows]
    .sort((a, b) => a.layer_order - b.layer_order)
    .map((r) => ({ id: r.id, type: r.type, name: r.name, role: (r.role ?? undefined) as PosterLayer["role"], locked: r.locked, props: r.props }) as PosterLayer);
}

export async function loadLayers(sql: Sql, designId: string) {
  return rowsToLayers(await sql<PosterLayerRow[]>`select * from poster_layers where design_id = ${designId} order by layer_order`);
}

export async function getPosterDetail(sql: Sql, id: string) {
  const [project] = await sql`
    select p.*,
           json_build_object('id', o.id, 'name', o.name, 'approval_required', o.approval_required, 'branding_locked', o.branding_locked) as organization,
           case when s.id is null then null else json_build_object('name', s.name) end as school,
           case when d.id is null then null else json_build_object('name', d.name) end as department
    from poster_projects p
    join organizations o on o.id = p.organization_id
    left join schools s on s.id = p.school_id
    left join departments d on d.id = p.department_id
    where p.id = ${id}`;
  if (!project) return null;
  const [[content], designs, [latestGeneration], approvals, comments] = await Promise.all([
    sql`select * from poster_content where project_id = ${id}`,
    sql`select id, name, concept_index, width, height, thumbnail_url, artwork_source, design_spec, version, download_count, created_at, generation_id
        from poster_designs where project_id = ${id} order by created_at desc, concept_index`,
    sql`select * from poster_generations where project_id = ${id} order by created_at desc limit 1`,
    sql`select * from approval_requests where project_id = ${id} order by created_at desc`,
    sql`select * from approval_comments where project_id = ${id} order by created_at`,
  ]);
  const ids = [...new Set([project.created_by, ...comments.map((c) => c.author_id), ...approvals.flatMap((a) => [a.requested_by, a.reviewer_id])].filter(Boolean))] as string[];
  const people = ids.length ? await sql<{ id: string; name: string }[]>`select id, coalesce(nullif(full_name, ''), email) as name from users where id = any(${ids}::uuid[])` : [];
  return {
    project,
    content: content ?? null,
    designs: [...designs],
    latestGeneration: latestGeneration ?? null,
    approvals: [...approvals],
    comments: [...comments],
    people: Object.fromEntries(people.map((p) => [p.id, p.name])),
  };
}
