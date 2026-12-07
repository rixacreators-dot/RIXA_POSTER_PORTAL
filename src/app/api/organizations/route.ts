import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canCreateOrganizations } from "@/lib/auth/permissions";
import { organizationSchema } from "@/lib/validation/schemas";

/** Organizations the caller belongs to (super admins see all). */
export const GET = withApi(async () => {
  const { user, sql } = await requireApiUser();
  const rows = user.isSuperAdmin
    ? await sql`select * from organizations order by name`
    : await sql`select o.* from organizations o join organization_members m on m.organization_id = o.id and m.user_id = ${user.id} order by o.name`;
  return ok(rows);
});

export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  if (!canCreateOrganizations(user)) throw new ApiError(403, "Only super administrators can create organizations.");
  const body = await parseBody(req, organizationSchema);
  const org = await sql.begin(async (tx) => {
    const [row] = await tx`insert into organizations ${tx({ ...body, created_by: user.id })} returning *`;
    await tx`insert into organization_members (organization_id, user_id) values (${row.id}, ${user.id})`;
    return row;
  });
  await logActivity({ organizationId: org.id, actorId: user.id, action: "organization.created", entityType: "organization", entityId: org.id, metadata: { name: body.name } });
  return ok(org, { status: 201 });
});
