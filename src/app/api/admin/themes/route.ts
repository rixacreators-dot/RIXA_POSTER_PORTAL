import { z } from "zod";
import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageTemplates } from "@/lib/auth/permissions";
import { THEME_MAP } from "@/modules/poster-engine/catalog";

const schema = z.object({ key: z.string().max(60), organizationId: z.string().uuid().nullable(), isActive: z.boolean() });

/** Enable/disable a theme globally (super admin) or for one organization. */
export const PATCH = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, schema);
  const theme = THEME_MAP[body.key];
  if (!theme) throw new ApiError(404, "Unknown theme.");
  if (body.organizationId ? !canManageTemplates(user, body.organizationId) : !user.isSuperAdmin) throw new ApiError(403, "You cannot manage themes here.");

  let q = supabase.from("design_themes").select("id").eq("key", body.key);
  q = body.organizationId ? q.eq("organization_id", body.organizationId) : q.is("organization_id", null);
  const { data: row } = await q.maybeSingle();
  const payload = {
    organization_id: body.organizationId, key: theme.key, name: theme.name, description: theme.description, palette: theme.palette,
    compatible_layouts: theme.layouts, typography: theme.typography, elements: theme.elements, categories: Object.keys(theme.categories), is_active: body.isActive,
  };
  const { error } = row ? await supabase.from("design_themes").update({ is_active: body.isActive }).eq("id", row.id) : await supabase.from("design_themes").insert(payload);
  dbError(error, "Could not update the theme.");
  await logActivity(supabase, { organizationId: body.organizationId, actorId: user.id, action: body.isActive ? "theme.enabled" : "theme.disabled", entityType: "design_theme", metadata: { key: body.key } });
  return ok({ key: body.key, isActive: body.isActive });
});
