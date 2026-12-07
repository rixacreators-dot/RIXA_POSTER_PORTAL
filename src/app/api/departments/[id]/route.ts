import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import type { Sql } from "@/lib/db";
import { definedKeys } from "@/lib/db/helpers";
import { departmentUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/departments/[id]">;

async function load(sql: Sql, id: string) {
  const [row] = await sql<{ id: string; organization_id: string }[]>`select id, organization_id from departments where id = ${id}`;
  if (!row) throw new ApiError(404, "Department not found.");
  return row;
}

export const PUT = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Department");
  const { user, sql } = await requireApiUser();
  const department = await load(sql, id);
  if (!canManageOrganization(user, department.organization_id)) throw new ApiError(403, "Only university administrators can edit departments.");
  const body = await parseBody(req, departmentUpdateSchema);
  const keys = definedKeys(body);
  if (keys.length === 0) throw new ApiError(400, "Nothing to update.");
  const [row] = await sql`update departments set ${sql(body, keys)} where id = ${id} returning *`;
  await logActivity({ organizationId: department.organization_id, actorId: user.id, action: "department.updated", entityType: "department", entityId: id });
  return ok(row);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Department");
  const { user, sql } = await requireApiUser();
  const department = await load(sql, id);
  if (!canManageOrganization(user, department.organization_id)) throw new ApiError(403, "Only university administrators can delete departments.");
  await sql`delete from departments where id = ${id}`;
  await logActivity({ organizationId: department.organization_id, actorId: user.id, action: "department.deleted", entityType: "department", entityId: id });
  return ok({ deleted: true });
});
