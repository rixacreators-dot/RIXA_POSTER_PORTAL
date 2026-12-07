import { z } from "zod";
import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageTemplates } from "@/lib/auth/permissions";
import { THEME_MAP } from "@/modules/poster-engine/catalog";

const schema = z.object({ key: z.string().max(60), organizationId: z.string().uuid().nullable(), isActive: z.boolean() });

/** Enable/disable a theme globally (super admin) or for one organization. */
export const PATCH = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, schema);
  const theme = THEME_MAP[body.key];
  if (!theme) throw new ApiError(404, "Unknown theme.");
  if (body.organizationId ? !canManageTemplates(user, body.organizationId) : !user.isSuperAdmin) throw new ApiError(403, "You cannot manage themes here.");

  const [row] = await sql<{ id: string }[]>`
    select id from design_themes where key = ${body.key} and organization_id is not distinct from ${body.organizationId}::uuid`;
  if (row) {
    await sql`update design_themes set is_active = ${body.isActive} where id = ${row.id}`;
  } else {
    await sql`
      insert into design_themes (organization_id, key, name, description, palette, compatible_layouts, typography, elements, categories, is_active)
      values (${body.organizationId}, ${theme.key}, ${theme.name}, ${theme.description}, ${theme.palette as never}, ${theme.layouts}, ${theme.typography},
              ${theme.elements}, ${Object.keys(theme.categories)}, ${body.isActive})`;
  }
  await logActivity({ organizationId: body.organizationId, actorId: user.id, action: body.isActive ? "theme.enabled" : "theme.disabled", entityType: "design_theme", metadata: { key: body.key } });
  return ok({ key: body.key, isActive: body.isActive });
});
