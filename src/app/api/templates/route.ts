import { ok, requireApiUser, withApi } from "@/lib/api/http";
import { memberOrgIds } from "@/lib/auth/permissions";

/** Active design templates and themes visible to the caller (global, plus their organizations). */
export const GET = withApi(async () => {
  const { user, sql } = await requireApiUser();
  const scope = user.isSuperAdmin ? sql`` : sql`and (organization_id is null or organization_id = any(${memberOrgIds(user)}::uuid[]))`;
  const [templates, themes] = await Promise.all([
    sql`select id, organization_id, name, description, theme_key, layout_key, typography_key, format, thumbnail_url, is_active
        from design_templates where is_active ${scope} order by name`,
    sql`select id, organization_id, key, name, description, palette, is_active from design_themes where true ${scope} order by name`,
  ]);
  return ok({ templates, themes });
});
