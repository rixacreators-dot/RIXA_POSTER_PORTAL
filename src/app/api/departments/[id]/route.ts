import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { departmentUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/departments/[id]">;

async function load(supabase: Awaited<ReturnType<typeof requireApiUser>>["supabase"], id: string) {
  const { data } = await supabase.from("departments").select("id, organization_id").eq("id", id).maybeSingle();
  if (!data) throw new ApiError(404, "Department not found.");
  return data;
}

export const PUT = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const dept = await load(supabase, id);
  if (!canManageOrganization(user, dept.organization_id)) throw new ApiError(403, "Only university administrators can edit departments.");
  const body = await parseBody(req, departmentUpdateSchema);
  const { data, error } = await supabase.from("departments").update(body).eq("id", id).select().single();
  dbError(error, "Could not update the department.");
  await logActivity(supabase, { organizationId: dept.organization_id, actorId: user.id, action: "department.updated", entityType: "department", entityId: id });
  return ok(data);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const dept = await load(supabase, id);
  if (!canManageOrganization(user, dept.organization_id)) throw new ApiError(403, "Only university administrators can delete departments.");
  const { error } = await supabase.from("departments").delete().eq("id", id);
  dbError(error, "Could not delete the department.");
  await logActivity(supabase, { organizationId: dept.organization_id, actorId: user.id, action: "department.deleted", entityType: "department", entityId: id });
  return ok({ deleted: true });
});
