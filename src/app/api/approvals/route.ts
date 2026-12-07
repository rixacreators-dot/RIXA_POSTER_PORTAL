import { ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";

/** Review queue: posters awaiting a decision (or decided) that the caller is allowed to review. */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const open = (searchParams(req).get("status") ?? "open") === "open";
  const statuses = open ? ["submitted", "under_review"] : ["approved", "rejected", "published"];
  const rows = await sql`
    select p.id, p.title, p.status, p.organization_id, p.school_id, p.department_id, p.created_by, p.selected_design_id, p.updated_at,
           json_build_object('name', o.name) as organization,
           case when s.id is null then null else json_build_object('name', s.name) end as school,
           case when dp.id is null then null else json_build_object('name', dp.name) end as department,
           case when c.project_id is null then null else json_build_object('person_name', coalesce(nullif(c.person_name, ''), concat_ws(' ', c.programme_title, c.programme_subtitle)), 'achievement_title', coalesce(nullif(c.achievement_title, ''), case when c.poster_type = 'admission' then 'Admissions' else c.poster_title end)) end as content,
           case when d.id is null then null else json_build_object('id', d.id, 'thumbnail_url', d.thumbnail_url, 'width', d.width, 'height', d.height) end as cover,
           coalesce(nullif(u.full_name, ''), u.email, 'User') as creator
    from poster_projects p
    join organizations o on o.id = p.organization_id
    left join schools s on s.id = p.school_id
    left join departments dp on dp.id = p.department_id
    left join poster_content c on c.project_id = p.id
    left join poster_designs d on d.id = p.selected_design_id
    left join users u on u.id = p.created_by
    where p.status::text = any(${statuses}::text[]) and public.can_review_project(p.id, ${user.id})
    order by p.updated_at ${open ? sql`asc` : sql`desc`}
    limit 200`;
  return ok(rows);
});
