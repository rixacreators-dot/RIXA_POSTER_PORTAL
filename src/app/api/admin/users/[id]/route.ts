import { ApiError, assertUuid, isUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { assertAccountControl } from "@/lib/auth/account-control";
import { canManageOrganization } from "@/lib/auth/permissions";
import { memberUpdateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/admin/users/[id]">;

/** Update a member's placement (school/department) or activation. */
export const PATCH = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "User");
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, memberUpdateSchema);
  if (!canManageOrganization(user, body.organizationId)) throw new ApiError(403, "Administrator access required for this organization.");
  if (id === user.id && body.isActive === false) throw new ApiError(400, "You cannot deactivate your own account.");

  if (body.schoolId !== undefined || body.departmentId !== undefined) {
    if (body.schoolId) {
      const [s] = await sql`select 1 from schools where id = ${body.schoolId} and organization_id = ${body.organizationId}`;
      if (!s) throw new ApiError(400, "School does not belong to this organization.");
    }
    if (body.departmentId) {
      const [d] = await sql`select 1 from departments where id = ${body.departmentId} and organization_id = ${body.organizationId}`;
      if (!d) throw new ApiError(400, "Department does not belong to this organization.");
    }
    const patch = { ...(body.schoolId !== undefined && { school_id: body.schoolId }), ...(body.departmentId !== undefined && { department_id: body.departmentId }) };
    const res = await sql`update organization_members set ${sql(patch)} where organization_id = ${body.organizationId} and user_id = ${id}`;
    if (res.count === 0) throw new ApiError(404, "This user is not a member of the organization.");
  }
  if (body.isActive !== undefined) {
    await assertAccountControl(sql, user, id, body.organizationId);
    await sql.begin(async (tx) => {
      await tx`update users set is_active = ${body.isActive!} where id = ${id}`;
      if (!body.isActive) await tx`delete from sessions where user_id = ${id}`;
    });
  }
  await logActivity({ organizationId: body.organizationId, actorId: user.id, action: "user.updated", entityType: "user", entityId: id, metadata: body });
  return ok({ updated: true });
});

/** Remove a member (and their roles) from an organization. */
export const DELETE = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "User");
  const { user, sql } = await requireApiUser();
  const organizationId = new URL(req.url).searchParams.get("organizationId");
  if (!isUuid(organizationId) || !canManageOrganization(user, organizationId)) throw new ApiError(403, "Administrator access required for this organization.");
  if (id === user.id) throw new ApiError(400, "You cannot remove yourself.");
  const removed = await sql.begin(async (tx) => {
    await tx`delete from user_roles where user_id = ${id} and organization_id = ${organizationId}`;
    const res = await tx`delete from organization_members where user_id = ${id} and organization_id = ${organizationId}`;
    await tx`update users set default_organization_id = null where id = ${id} and default_organization_id = ${organizationId}`;
    return res.count;
  });
  if (removed === 0) throw new ApiError(404, "This user is not a member of the organization.");
  await logActivity({ organizationId, actorId: user.id, action: "user.removed", entityType: "user", entityId: id });
  return ok({ removed: true });
});
