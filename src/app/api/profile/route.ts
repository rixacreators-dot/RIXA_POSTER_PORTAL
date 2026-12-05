import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { isOrgMember } from "@/lib/auth/permissions";
import { profileSchema } from "@/lib/validation/schemas";

export const PUT = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, profileSchema);
  if (body.default_organization_id && !isOrgMember(user, body.default_organization_id)) throw new ApiError(400, "You are not a member of that organization.");
  const { data, error } = await supabase.from("profiles").update(body).eq("id", user.id).select().single();
  dbError(error, "Could not update your profile.");
  return ok(data);
});
