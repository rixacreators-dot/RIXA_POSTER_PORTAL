import { ApiError, dbError, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { departmentSchema } from "@/lib/validation/schemas";

/** Departments of a school (?schoolId=) or of an organization (?organizationId=). */
export const GET = withApi(async (req) => {
  const { supabase } = await requireApiUser();
  const sp = searchParams(req);
  const schoolId = sp.get("schoolId");
  const organizationId = sp.get("organizationId");
  if (!schoolId && !organizationId) throw new ApiError(400, "schoolId or organizationId is required.");
  let query = supabase.from("departments").select("*").order("name");
  query = schoolId ? query.eq("school_id", schoolId) : query.eq("organization_id", organizationId!);
  const { data, error } = await query;
  dbError(error);
  return ok(data ?? []);
});

export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, departmentSchema);
  const { data: school } = await supabase.from("schools").select("organization_id").eq("id", body.school_id).maybeSingle();
  if (!school) throw new ApiError(404, "School not found.");
  if (!canManageOrganization(user, school.organization_id)) throw new ApiError(403, "Only university administrators can add departments.");
  const { data, error } = await supabase.from("departments").insert({ ...body, organization_id: school.organization_id }).select().single();
  dbError(error, "Could not create the department.");
  await logActivity(supabase, { organizationId: school.organization_id, actorId: user.id, action: "department.created", entityType: "department", entityId: data!.id, metadata: { name: body.name } });
  return ok(data, { status: 201 });
});
