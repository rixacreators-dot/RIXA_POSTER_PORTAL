import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { memberUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/admin/users/[id]">;

/** Update a member's placement (school/department) or activation. */
export const PATCH = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, memberUpdateSchema);
  if (!canManageOrganization(user, body.organizationId)) throw new ApiError(403, "Administrator access required for this organization.");
  if (id === user.id && body.isActive === false) throw new ApiError(400, "You cannot deactivate your own account.");

  if (body.schoolId !== undefined || body.departmentId !== undefined) {
    const { error } = await supabase
      .from("organization_members")
      .update({ ...(body.schoolId !== undefined && { school_id: body.schoolId }), ...(body.departmentId !== undefined && { department_id: body.departmentId }) })
      .eq("organization_id", body.organizationId)
      .eq("user_id", id);
    dbError(error, "Could not update the membership.");
  }
  if (body.isActive !== undefined) {
    if (!hasServiceRole()) throw new ApiError(503, "Changing account status needs SUPABASE_SERVICE_ROLE_KEY.");
    const admin = createAdminClient();
    const { data: member } = await admin.from("organization_members").select("id").eq("organization_id", body.organizationId).eq("user_id", id).maybeSingle();
    if (!member && !user.isSuperAdmin) throw new ApiError(404, "This user is not a member of the organization.");
    await admin.from("profiles").update({ is_active: body.isActive }).eq("id", id);
    await admin.auth.admin.updateUserById(id, { ban_duration: body.isActive ? "none" : "876000h" });
  }
  await logActivity(supabase, { organizationId: body.organizationId, actorId: user.id, action: "user.updated", entityType: "user", entityId: id, metadata: body });
  return ok({ updated: true });
});

/** Remove a member (and their roles) from an organization. */
export const DELETE = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const organizationId = new URL(req.url).searchParams.get("organizationId");
  if (!organizationId || !canManageOrganization(user, organizationId)) throw new ApiError(403, "Administrator access required for this organization.");
  if (id === user.id) throw new ApiError(400, "You cannot remove yourself.");
  await supabase.from("user_roles").delete().eq("user_id", id).eq("organization_id", organizationId);
  const { error } = await supabase.from("organization_members").delete().eq("user_id", id).eq("organization_id", organizationId);
  dbError(error, "Could not remove the member.");
  await logActivity(supabase, { organizationId, actorId: user.id, action: "user.removed", entityType: "user", entityId: id });
  return ok({ removed: true });
});
