import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization, isOrgMember } from "@/lib/auth/permissions";
import { definedKeys } from "@/lib/db/helpers";
import { organizationUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/organizations/[id]">;

export const GET = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Organization");
  const { user, sql } = await requireApiUser();
  if (!isOrgMember(user, id)) throw new ApiError(404, "Organization not found.");
  const [org] = await sql`select * from organizations where id = ${id}`;
  if (!org) throw new ApiError(404, "Organization not found.");
  return ok(org);
});

export const PUT = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Organization");
  const { user, sql } = await requireApiUser();
  if (!canManageOrganization(user, id)) throw new ApiError(403, "Only university administrators can edit this organization.");
  const body = await parseBody(req, organizationUpdateSchema);
  const keys = definedKeys(body);
  if (keys.length === 0) throw new ApiError(400, "Nothing to update.");
  const [org] = await sql`update organizations set ${sql(body, keys)} where id = ${id} returning *`;
  if (!org) throw new ApiError(404, "Organization not found.");
  await logActivity({ organizationId: id, actorId: user.id, action: "organization.updated", entityType: "organization", entityId: id, metadata: { fields: keys } });
  return ok(org);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Organization");
  const { user, sql } = await requireApiUser();
  if (!user.isSuperAdmin) throw new ApiError(403, "Only super administrators can delete organizations.");
  const result = await sql`delete from organizations where id = ${id}`;
  if (!result.count) throw new ApiError(404, "Organization not found.");
  await logActivity({ organizationId: null, actorId: user.id, action: "organization.deleted", entityType: "organization", entityId: id });
  return ok({ deleted: true });
});
