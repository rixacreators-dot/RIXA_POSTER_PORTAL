import "server-only";
import { ApiError } from "@/lib/api/http";
import type { Queryable as Sql } from "./index";

/** Keys of a validated (Zod-parsed) patch object whose value is not undefined. */
export function definedKeys<T extends object>(patch: T): (keyof T & string)[] {
  return (Object.keys(patch) as (keyof T & string)[]).filter((k) => patch[k] !== undefined);
}

/** Load a project's access fields or throw 404. */
export async function loadProjectAccess(sql: Sql, id: string) {
  const [p] = await sql<{ id: string; organization_id: string; school_id: string | null; department_id: string | null; created_by: string; status: string; title: string; selected_design_id: string | null }[]>`
    select id, organization_id, school_id, department_id, created_by, status, title, selected_design_id from poster_projects where id = ${id}`;
  if (!p) throw new ApiError(404, "Poster not found.");
  return p;
}

/** Load a design together with its project's access fields or throw 404. */
export async function loadDesignAccess(sql: Sql, id: string) {
  const [d] = await sql<{ id: string; project_id: string; organization_id: string; version: number; design_spec: unknown; thumbnail_url: string | null; school_id: string | null; department_id: string | null; created_by: string; status: string; branding_locked: boolean }[]>`
    select d.id, d.project_id, d.organization_id, d.version, d.design_spec, d.thumbnail_url,
           p.school_id, p.department_id, p.created_by, p.status, o.branding_locked
    from poster_designs d
    join poster_projects p on p.id = d.project_id
    join organizations o on o.id = d.organization_id
    where d.id = ${id}`;
  if (!d) throw new ApiError(404, "Design not found.");
  return d;
}
