import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canCreateOrganizations } from "@/lib/auth/permissions";
import { organizationSchema } from "@/lib/validation/schemas";

/** Organizations the caller belongs to (super admins see all). */
export const GET = withApi(async () => {
  const { supabase } = await requireApiUser();
  const { data, error } = await supabase.from("organizations").select("*").order("name");
  dbError(error);
  return ok(data ?? []);
});

export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  if (!canCreateOrganizations(user)) throw new ApiError(403, "Only super administrators can create organizations.");
  const body = await parseBody(req, organizationSchema);
  const { data, error } = await supabase.from("organizations").insert({ ...body, created_by: user.id }).select().single();
  dbError(error, "Could not create the organization.");
  // the creator administers what they create
  await supabase.from("organization_members").insert({ organization_id: data!.id, user_id: user.id });
  await logActivity(supabase, { organizationId: data!.id, actorId: user.id, action: "organization.created", entityType: "organization", entityId: data!.id, metadata: { name: body.name } });
  return ok(data, { status: 201 });
});
