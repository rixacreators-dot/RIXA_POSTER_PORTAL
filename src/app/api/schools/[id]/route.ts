import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import type { Sql } from "@/lib/db";
import { definedKeys } from "@/lib/db/helpers";
import { schoolUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/schools/[id]">;

async function load(sql: Sql, id: string) {
  const [row] = await sql<{ id: string; organization_id: string }[]>`select id, organization_id from schools where id = ${id}`;
  if (!row) throw new ApiError(404, "School not found.");
  return row;
}

export const PUT = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "School");
  const { user, sql } = await requireApiUser();
  const school = await load(sql, id);
  if (!canManageOrganization(user, school.organization_id)) throw new ApiError(403, "Only university administrators can edit schools.");
  const body = await parseBody(req, schoolUpdateSchema);
  const keys = definedKeys(body);
  if (keys.length === 0) throw new ApiError(400, "Nothing to update.");
  const [row] = await sql`update schools set ${sql(body, keys)} where id = ${id} returning *`;
  await logActivity({ organizationId: school.organization_id, actorId: user.id, action: "school.updated", entityType: "school", entityId: id });
  return ok(row);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "School");
  const { user, sql } = await requireApiUser();
  const school = await load(sql, id);
  if (!canManageOrganization(user, school.organization_id)) throw new ApiError(403, "Only university administrators can delete schools.");
  await sql`delete from schools where id = ${id}`;
  await logActivity({ organizationId: school.organization_id, actorId: user.id, action: "school.deleted", entityType: "school", entityId: id });
  return ok({ deleted: true });
});
