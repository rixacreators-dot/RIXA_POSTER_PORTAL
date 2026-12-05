import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageTemplates } from "@/lib/auth/permissions";
import { templateSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/admin/templates/[id]">;

async function authorize(supabase: Awaited<ReturnType<typeof requireApiUser>>["supabase"], user: Awaited<ReturnType<typeof requireApiUser>>["user"], id: string) {
  const { data } = await supabase.from("design_templates").select("id, organization_id").eq("id", id).maybeSingle();
  if (!data) throw new ApiError(404, "Template not found.");
  if (data.organization_id ? !canManageTemplates(user, data.organization_id) : !user.isSuperAdmin) throw new ApiError(403, "You cannot manage this template.");
  return data;
}

export const PUT = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const t = await authorize(supabase, user, id);
  const body = await parseBody(req, templateSchema.partial().omit({ organization_id: true }));
  const { data, error } = await supabase.from("design_templates").update(body).eq("id", id).select().single();
  dbError(error, "Could not update the template.");
  await logActivity(supabase, { organizationId: t.organization_id, actorId: user.id, action: "template.updated", entityType: "design_template", entityId: id });
  return ok(data);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const t = await authorize(supabase, user, id);
  const { error } = await supabase.from("design_templates").delete().eq("id", id);
  dbError(error, "Could not delete the template.");
  await logActivity(supabase, { organizationId: t.organization_id, actorId: user.id, action: "template.deleted", entityType: "design_template", entityId: id });
  return ok({ deleted: true });
});
