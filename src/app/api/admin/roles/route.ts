import { ApiError, isUuid, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { roleAssignSchema } from "@/lib/validation/schemas";

/** Grant a scoped role. University admins manage their org; only super admins grant super admin. */
export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, roleAssignSchema);
  if (body.role === "super_admin" ? !user.isSuperAdmin : !canManageOrganization(user, body.organizationId!)) throw new ApiError(403, "You cannot grant this role.");
  const [target] = await sql`select id from users where id = ${body.userId}`;
  if (!target) throw new ApiError(404, "User not found.");

  const role = await sql.begin(async (tx) => {
    if (body.organizationId) {
      if (body.schoolId) {
        const [s] = await tx`select 1 from schools where id = ${body.schoolId} and organization_id = ${body.organizationId}`;
        if (!s) throw new ApiError(400, "School does not belong to this organization.");
      }
      if (body.departmentId) {
        const [d] = await tx`select 1 from departments where id = ${body.departmentId} and organization_id = ${body.organizationId}`;
        if (!d) throw new ApiError(400, "Department does not belong to this organization.");
      }
      await tx`insert into organization_members (organization_id, user_id) values (${body.organizationId}, ${body.userId}) on conflict (organization_id, user_id) do nothing`;
    }
    const [row] = await tx`
      insert into user_roles (user_id, role, organization_id, school_id, department_id)
      values (${body.userId}, ${body.role}, ${body.organizationId ?? null},
              ${body.role === "dean" ? body.schoolId ?? null : null}, ${body.role === "hod" ? body.departmentId ?? null : null})
      returning *`;
    return row;
  });
  await logActivity({ organizationId: body.organizationId ?? null, actorId: user.id, action: "role.granted", entityType: "user", entityId: body.userId, metadata: { role: body.role } });
  return ok(role, { status: 201 });
});

/** Revoke a role (?id=). */
export const DELETE = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const id = searchParams(req).get("id");
  if (!isUuid(id)) throw new ApiError(400, "id is required.");
  const [role] = await sql<{ id: string; user_id: string; role: string; organization_id: string | null }[]>`select id, user_id, role, organization_id from user_roles where id = ${id}`;
  if (!role) throw new ApiError(404, "Role not found.");
  if (role.role === "super_admin" ? !user.isSuperAdmin : !role.organization_id || !canManageOrganization(user, role.organization_id)) throw new ApiError(403, "You cannot revoke this role.");
  await sql.begin(async (tx) => {
    if (role.role === "super_admin") {
      await tx`select pg_advisory_xact_lock(727401)`;
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from user_roles where role = 'super_admin'`;
      if (n <= 1) throw new ApiError(400, "The platform must keep at least one super administrator.");
    }
    await tx`delete from user_roles where id = ${id}`;
  });
  await logActivity({ organizationId: role.organization_id, actorId: user.id, action: "role.revoked", entityType: "user", entityId: role.user_id, metadata: { role: role.role } });
  return ok({ revoked: true });
});
