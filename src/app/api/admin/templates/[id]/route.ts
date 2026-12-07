import { z } from "zod";
import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageTemplates, type SessionUser } from "@/lib/auth/permissions";
import type { Sql } from "@/lib/db";
import { definedKeys } from "@/lib/db/helpers";

type Ctx = RouteContext<"/api/admin/templates/[id]">;

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

async function authorize(sql: Sql, user: SessionUser, id: string) {
  const [t] = await sql<{ id: string; organization_id: string | null }[]>`select id, organization_id from design_templates where id = ${id}`;
  if (!t) throw new ApiError(404, "Template not found.");
  if (t.organization_id ? !canManageTemplates(user, t.organization_id) : !user.isSuperAdmin) throw new ApiError(403, "You cannot manage this template.");
  return t;
}

export const PUT = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Template");
  const { user, sql } = await requireApiUser();
  const t = await authorize(sql, user, id);
  const body = await parseBody(req, updateSchema);
  const keys = definedKeys(body);
  if (keys.length === 0) throw new ApiError(400, "Nothing to update.");
  const [row] = await sql`update design_templates set ${sql(body, keys)} where id = ${id} returning *`;
  await logActivity({ organizationId: t.organization_id, actorId: user.id, action: "template.updated", entityType: "design_template", entityId: id });
  return ok(row);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Template");
  const { user, sql } = await requireApiUser();
  const t = await authorize(sql, user, id);
  await sql`delete from design_templates where id = ${id}`;
  await logActivity({ organizationId: t.organization_id, actorId: user.id, action: "template.deleted", entityType: "design_template", entityId: id });
  return ok({ deleted: true });
});
