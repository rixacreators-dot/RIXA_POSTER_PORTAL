import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageTemplates, memberOrgIds } from "@/lib/auth/permissions";
import { templateSchema } from "@/lib/validation/schemas";
import { LAYOUTS, THEME_MAP, TYPOGRAPHY } from "@/modules/poster-engine/catalog";

/** All templates the caller can see (global + their organizations), including inactive ones. */
export const GET = withApi(async () => {
  const { user, sql } = await requireApiUser();
  const rows = user.isSuperAdmin
    ? await sql`select * from design_templates order by created_at desc`
    : await sql`select * from design_templates where organization_id is null or organization_id = any(${memberOrgIds(user)}::uuid[]) order by created_at desc`;
  return ok(rows);
});

export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, templateSchema);
  if (body.organization_id ? !canManageTemplates(user, body.organization_id) : !user.isSuperAdmin) throw new ApiError(403, "You cannot create templates here.");
  if (!THEME_MAP[body.theme_key] || !LAYOUTS[body.layout_key] || (body.typography_key && !TYPOGRAPHY[body.typography_key])) throw new ApiError(400, "Unknown theme, layout or typography.");
  if (!THEME_MAP[body.theme_key].layouts.includes(body.layout_key)) throw new ApiError(400, `${THEME_MAP[body.theme_key].name} is not designed for the ${LAYOUTS[body.layout_key].name} layout.`);
  const [row] = await sql`
    insert into design_templates (organization_id, name, description, theme_key, layout_key, typography_key, format, layers, is_active, created_by)
    values (${body.organization_id}, ${body.name}, ${body.description ?? null}, ${body.theme_key}, ${body.layout_key}, ${body.typography_key ?? null},
            ${body.format as never}, ${body.layers as never}, ${body.is_active}, ${user.id})
    returning *`;
  await logActivity({ organizationId: body.organization_id, actorId: user.id, action: "template.created", entityType: "design_template", entityId: row.id, metadata: { name: body.name } });
  return ok(row, { status: 201 });
});
