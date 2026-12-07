import { ApiError, isUuid, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization, isOrgMember } from "@/lib/auth/permissions";
import { schoolSchema } from "@/lib/validation/schemas";

/** Schools of an organization (?organizationId=). */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (!isUuid(organizationId)) throw new ApiError(400, "organizationId is required.");
  if (!isOrgMember(user, organizationId)) throw new ApiError(403, "You are not a member of this organization.");
  return ok(await sql`select * from schools where organization_id = ${organizationId} order by name`);
});

export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, schoolSchema);
  if (!canManageOrganization(user, body.organization_id)) throw new ApiError(403, "Only university administrators can add schools.");
  const [school] = await sql`insert into schools ${sql(body, "organization_id", "name", "logo_url")} returning *`;
  await logActivity({ organizationId: body.organization_id, actorId: user.id, action: "school.created", entityType: "school", entityId: school.id, metadata: { name: body.name } });
  return ok(school, { status: 201 });
});
