import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { organizationUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/organizations/[id]">;

export const GET = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { supabase } = await requireApiUser();
  const { data, error } = await supabase.from("organizations").select("*").eq("id", id).maybeSingle();
  dbError(error);
  if (!data) throw new ApiError(404, "Organization not found.");
  return ok(data);
});

export const PUT = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  if (!canManageOrganization(user, id)) throw new ApiError(403, "Only university administrators can edit this organization.");
  const body = await parseBody(req, organizationUpdateSchema);
  const { data, error } = await supabase.from("organizations").update(body).eq("id", id).select().maybeSingle();
  dbError(error, "Could not update the organization.");
  if (!data) throw new ApiError(404, "Organization not found.");
  await logActivity(supabase, { organizationId: id, actorId: user.id, action: "organization.updated", entityType: "organization", entityId: id, metadata: { fields: Object.keys(body) } });
  return ok(data);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  if (!user.isSuperAdmin) throw new ApiError(403, "Only super administrators can delete organizations.");
  const { error, count } = await supabase.from("organizations").delete({ count: "exact" }).eq("id", id);
  dbError(error, "Could not delete the organization.");
  if (!count) throw new ApiError(404, "Organization not found.");
  await logActivity(supabase, { organizationId: null, actorId: user.id, action: "organization.deleted", entityType: "organization", entityId: id });
  return ok({ deleted: true });
});
