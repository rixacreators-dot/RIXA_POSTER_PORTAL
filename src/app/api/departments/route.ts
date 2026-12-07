import { ApiError, isUuid, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization, isOrgMember } from "@/lib/auth/permissions";
import { departmentSchema } from "@/lib/validation/schemas";

/** Departments of a school (?schoolId=) or of an organization (?organizationId=). */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const sp = searchParams(req);
  const schoolId = sp.get("schoolId");
  const organizationId = sp.get("organizationId");
  if (isUuid(schoolId)) {
    const [school] = await sql<{ organization_id: string }[]>`select organization_id from schools where id = ${schoolId}`;
    if (!school || !isOrgMember(user, school.organization_id)) throw new ApiError(404, "School not found.");
    return ok(await sql`select * from departments where school_id = ${schoolId} order by name`);
  }
  if (isUuid(organizationId)) {
    if (!isOrgMember(user, organizationId)) throw new ApiError(403, "You are not a member of this organization.");
    return ok(await sql`select * from departments where organization_id = ${organizationId} order by name`);
  }
  throw new ApiError(400, "schoolId or organizationId is required.");
});

export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, departmentSchema);
  const [school] = await sql<{ organization_id: string }[]>`select organization_id from schools where id = ${body.school_id}`;
  if (!school) throw new ApiError(404, "School not found.");
  if (!canManageOrganization(user, school.organization_id)) throw new ApiError(403, "Only university administrators can add departments.");
  const [dept] = await sql`
    insert into departments (school_id, organization_id, name, logo_url)
    values (${body.school_id}, ${school.organization_id}, ${body.name}, ${body.logo_url ?? null}) returning *`;
  await logActivity({ organizationId: school.organization_id, actorId: user.id, action: "department.created", entityType: "department", entityId: dept.id, metadata: { name: body.name } });
  return ok(dept, { status: 201 });
});
