import { ApiError, dbError, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { adminOrgIds, canManageOrganization } from "@/lib/auth/permissions";
import { publicEnv } from "@/lib/env";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { inviteSchema } from "@/lib/validation/schemas";

/** Members of an organization with their roles (?organizationId=). Super admins may omit it. */
export const GET = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (!user.isSuperAdmin && (!organizationId || !canManageOrganization(user, organizationId))) {
    if (!organizationId && adminOrgIds(user).length === 0) throw new ApiError(403, "Administrator access required.");
    if (organizationId) throw new ApiError(403, "Administrator access required for this organization.");
  }
  const orgIds = organizationId ? [organizationId] : user.isSuperAdmin ? null : adminOrgIds(user);

  let membersQuery = supabase.from("organization_members").select("id, organization_id, user_id, school_id, department_id, created_at");
  if (orgIds) membersQuery = membersQuery.in("organization_id", orgIds);
  const { data: members, error } = await membersQuery.limit(2000);
  dbError(error);

  let userIds = [...new Set((members ?? []).map((m) => m.user_id))];
  if (!orgIds && user.isSuperAdmin) {
    const { data: all } = await supabase.from("profiles").select("id").limit(2000);
    userIds = [...new Set([...userIds, ...(all ?? []).map((p) => p.id)])];
  }
  if (userIds.length === 0) return ok([]);

  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, designation, is_active, created_at").in("id", userIds),
    supabase.from("user_roles").select("*").in("user_id", userIds),
  ]);
  return ok(
    (profiles ?? []).map((p) => ({
      ...p,
      memberships: (members ?? []).filter((m) => m.user_id === p.id),
      roles: (roles ?? []).filter((r) => r.user_id === p.id && (!orgIds || r.organization_id === null || orgIds.includes(r.organization_id))),
    })),
  );
});

/** Invite a user by email (or attach an existing account) to an organization with a role. */
export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, inviteSchema);
  if (!canManageOrganization(user, body.organizationId)) throw new ApiError(403, "Only university administrators can add members.");
  if (!hasServiceRole()) throw new ApiError(503, "Inviting users needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  if (body.role === "dean" && !body.schoolId) throw new ApiError(400, "A dean must be assigned to a school.");
  if (body.role === "hod" && !body.departmentId) throw new ApiError(400, "An HOD must be assigned to a department.");

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id").ilike("email", body.email).maybeSingle();
  let userId = existing?.id as string | undefined;
  let invited = false;
  if (!userId) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(body.email, {
      data: { full_name: body.fullName },
      redirectTo: `${publicEnv.siteUrl}/auth/callback?next=/settings`,
    });
    if (error || !data.user) throw new ApiError(400, `Could not invite this email: ${error?.message ?? "unknown error"}`);
    userId = data.user.id;
    invited = true;
  }

  const { error: memberErr } = await admin.from("organization_members").upsert(
    { organization_id: body.organizationId, user_id: userId, school_id: body.schoolId ?? null, department_id: body.departmentId ?? null },
    { onConflict: "organization_id,user_id" },
  );
  dbError(memberErr, "Could not add the membership.");
  const { error: roleErr } = await supabase.from("user_roles").insert({
    user_id: userId, role: body.role, organization_id: body.organizationId,
    school_id: body.role === "dean" ? body.schoolId : null, department_id: body.role === "hod" ? body.departmentId : null,
  });
  if (roleErr && roleErr.code !== "23505") dbError(roleErr, "Could not assign the role.");

  await logActivity(supabase, { organizationId: body.organizationId, actorId: user.id, action: invited ? "user.invited" : "user.added", entityType: "user", entityId: userId, metadata: { email: body.email, role: body.role } });
  return ok({ userId, invited }, { status: 201 });
});
