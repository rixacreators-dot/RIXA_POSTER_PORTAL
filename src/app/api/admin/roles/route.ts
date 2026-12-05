import { ApiError, dbError, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { roleAssignSchema } from "@/lib/validation/schemas";

/** Grant a scoped role. University admins manage their org; only super admins grant super admin. */
export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, roleAssignSchema);
  if (body.role === "super_admin" ? !user.isSuperAdmin : !canManageOrganization(user, body.organizationId!)) throw new ApiError(403, "You cannot grant this role.");

  if (body.organizationId) {
    if (body.schoolId) {
      const { data } = await supabase.from("schools").select("id").eq("id", body.schoolId).eq("organization_id", body.organizationId).maybeSingle();
      if (!data) throw new ApiError(400, "School does not belong to this organization.");
    }
    if (body.departmentId) {
      const { data } = await supabase.from("departments").select("id").eq("id", body.departmentId).eq("organization_id", body.organizationId).maybeSingle();
      if (!data) throw new ApiError(400, "Department does not belong to this organization.");
    }
    const { error: mErr } = await supabase.from("organization_members").upsert({ organization_id: body.organizationId, user_id: body.userId }, { onConflict: "organization_id,user_id", ignoreDuplicates: true });
    dbError(mErr, "Could not add the membership.");
  }

  const { data, error } = await supabase
    .from("user_roles")
    .insert({
      user_id: body.userId, role: body.role, organization_id: body.organizationId ?? null,
      school_id: body.role === "dean" ? body.schoolId : null, department_id: body.role === "hod" ? body.departmentId : null,
    })
    .select()
    .single();
  dbError(error, "Could not assign the role.");
  await logActivity(supabase, { organizationId: body.organizationId ?? null, actorId: user.id, action: "role.granted", entityType: "user", entityId: body.userId, metadata: { role: body.role } });
  return ok(data, { status: 201 });
});

/** Revoke a role (?id=). */
export const DELETE = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const id = searchParams(req).get("id");
  if (!id) throw new ApiError(400, "id is required.");
  const { data: role } = await supabase.from("user_roles").select("*").eq("id", id).maybeSingle();
  if (!role) throw new ApiError(404, "Role not found.");
  if (role.role === "super_admin" ? !user.isSuperAdmin : !canManageOrganization(user, role.organization_id)) throw new ApiError(403, "You cannot revoke this role.");
  if (role.role === "super_admin") {
    const { count } = await supabase.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "super_admin");
    if ((count ?? 0) <= 1) throw new ApiError(400, "The platform must keep at least one super administrator.");
  }
  const { error } = await supabase.from("user_roles").delete().eq("id", id);
  dbError(error, "Could not revoke the role.");
  await logActivity(supabase, { organizationId: role.organization_id, actorId: user.id, action: "role.revoked", entityType: "user", entityId: role.user_id, metadata: { role: role.role } });
  return ok({ revoked: true });
});
