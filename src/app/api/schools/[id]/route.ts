import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { schoolUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/schools/[id]">;

async function load(supabase: Awaited<ReturnType<typeof requireApiUser>>["supabase"], id: string) {
  const { data } = await supabase.from("schools").select("id, organization_id").eq("id", id).maybeSingle();
  if (!data) throw new ApiError(404, "School not found.");
  return data;
}

export const PUT = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const school = await load(supabase, id);
  if (!canManageOrganization(user, school.organization_id)) throw new ApiError(403, "Only university administrators can edit schools.");
  const body = await parseBody(req, schoolUpdateSchema);
  const { data, error } = await supabase.from("schools").update(body).eq("id", id).select().single();
  dbError(error, "Could not update the school.");
  await logActivity(supabase, { organizationId: school.organization_id, actorId: user.id, action: "school.updated", entityType: "school", entityId: id });
  return ok(data);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const school = await load(supabase, id);
  if (!canManageOrganization(user, school.organization_id)) throw new ApiError(403, "Only university administrators can delete schools.");
  const { error } = await supabase.from("schools").delete().eq("id", id);
  dbError(error, "Could not delete the school.");
  await logActivity(supabase, { organizationId: school.organization_id, actorId: user.id, action: "school.deleted", entityType: "school", entityId: id });
  return ok({ deleted: true });
});
