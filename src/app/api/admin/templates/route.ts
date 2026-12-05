import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageTemplates } from "@/lib/auth/permissions";
import { templateSchema } from "@/lib/validation/schemas";
import { LAYOUTS, THEME_MAP, TYPOGRAPHY } from "@/modules/poster-engine/catalog";

export const GET = withApi(async () => {
  const { supabase } = await requireApiUser();
  const { data, error } = await supabase.from("design_templates").select("*").order("created_at", { ascending: false });
  dbError(error);
  return ok(data ?? []);
});

export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, templateSchema);
  if (body.organization_id ? !canManageTemplates(user, body.organization_id) : !user.isSuperAdmin) throw new ApiError(403, "You cannot create templates here.");
  if (!THEME_MAP[body.theme_key] || !LAYOUTS[body.layout_key] || (body.typography_key && !TYPOGRAPHY[body.typography_key])) throw new ApiError(400, "Unknown theme, layout or typography.");
  if (!THEME_MAP[body.theme_key].layouts.includes(body.layout_key)) throw new ApiError(400, `${THEME_MAP[body.theme_key].name} is not designed for the ${LAYOUTS[body.layout_key].name} layout.`);
  const { data, error } = await supabase.from("design_templates").insert({ ...body, created_by: user.id }).select().single();
  dbError(error, "Could not create the template.");
  await logActivity(supabase, { organizationId: body.organization_id, actorId: user.id, action: "template.created", entityType: "design_template", entityId: data!.id, metadata: { name: body.name } });
  return ok(data, { status: 201 });
});
