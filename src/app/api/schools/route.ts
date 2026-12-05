import { ApiError, dbError, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { schoolSchema } from "@/lib/validation/schemas";

/** Schools of an organization (?organizationId=). */
export const GET = withApi(async (req) => {
  const { supabase } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (!organizationId) throw new ApiError(400, "organizationId is required.");
  const { data, error } = await supabase.from("schools").select("*").eq("organization_id", organizationId).order("name");
  dbError(error);
  return ok(data ?? []);
});

export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, schoolSchema);
  if (!canManageOrganization(user, body.organization_id)) throw new ApiError(403, "Only university administrators can add schools.");
  const { data, error } = await supabase.from("schools").insert(body).select().single();
  dbError(error, "Could not create the school.");
  await logActivity(supabase, { organizationId: body.organization_id, actorId: user.id, action: "school.created", entityType: "school", entityId: data!.id, metadata: { name: body.name } });
  return ok(data, { status: 201 });
});
