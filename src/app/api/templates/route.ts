import { dbError, ok, requireApiUser, withApi } from "@/lib/api/http";

/** Active design templates and themes visible to the caller. */
export const GET = withApi(async () => {
  const { supabase } = await requireApiUser();
  const [templates, themes] = await Promise.all([
    supabase.from("design_templates").select("id, organization_id, name, description, theme_key, layout_key, typography_key, format, thumbnail_url, is_active").eq("is_active", true).order("name"),
    supabase.from("design_themes").select("id, organization_id, key, name, description, palette, is_active").order("name"),
  ]);
  dbError(templates.error);
  dbError(themes.error);
  return ok({ templates: templates.data ?? [], themes: themes.data ?? [] });
});
