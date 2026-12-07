import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { isOrgMember } from "@/lib/auth/permissions";
import { definedKeys } from "@/lib/db/helpers";
import { profileSchema } from "@/lib/validation/schemas";

export const PUT = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, profileSchema);
  if (body.default_organization_id && !isOrgMember(user, body.default_organization_id)) throw new ApiError(400, "You are not a member of that organization.");
  const [row] = await sql`
    update users set ${sql(body, definedKeys(body))} where id = ${user.id}
    returning id, email, full_name, designation, avatar_url, default_organization_id`;
  return ok(row);
});
