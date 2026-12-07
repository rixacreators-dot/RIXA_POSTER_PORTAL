import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canEditProject, canViewProject, hasRole } from "@/lib/auth/permissions";
import { loadDesignAccess } from "@/lib/db/helpers";
import { removeFiles } from "@/lib/storage/assets";
import { designSaveSchema } from "@/lib/validation/schemas";
import { loadLayers } from "@/modules/posters/queries";

type Ctx = RouteContext<"/api/designs/[id]">;

const BRANDING_ROLES = new Set(["official_logo", "school_logo", "department_logo", "organization_name", "qr_code"]);
const stable = (v: unknown): string => JSON.stringify(v, (_k, val) => (val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val));

/** Design with its ordered, renderer-agnostic layers. */
export const GET = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Design");
  const { user, sql } = await requireApiUser();
  const access = await loadDesignAccess(sql, id);
  if (!canViewProject(user, access)) throw new ApiError(404, "Design not found.");
  const [[design], layers, [fav]] = await Promise.all([
    sql`select d.*, json_build_object('id', p.id, 'title', p.title, 'status', p.status) as project
        from poster_designs d join poster_projects p on p.id = d.project_id where d.id = ${id}`,
    loadLayers(sql, id),
    sql`select 1 from favorites where design_id = ${id} and user_id = ${user.id}`,
  ]);
  return ok({
    design,
    layers,
    favorite: Boolean(fav),
    permissions: {
      canEdit: canEditProject(user, access),
      canUnlockBranding: hasRole(user, "university_admin", access.organization_id) || !access.branding_locked,
    },
  });
});

/** Save editor changes atomically (optimistic version check, branding lock enforced). */
export const PUT = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Design");
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, designSaveSchema);
  const access = await loadDesignAccess(sql, id);
  if (!canViewProject(user, access)) throw new ApiError(404, "Design not found.");
  if (!canEditProject(user, access)) throw new ApiError(403, "You cannot edit this design.");

  if (access.branding_locked && !hasRole(user, "university_admin", access.organization_id)) {
    const locked = await sql<{ id: string; role: string | null; props: unknown }[]>`select id, role, props from poster_layers where design_id = ${id} and locked`;
    for (const row of locked) {
      if (!row.role || !BRANDING_ROLES.has(row.role)) continue;
      const next = body.layers.find((l) => l.id === row.id);
      if (!next || !next.locked || stable(next.props) !== stable(row.props)) {
        throw new ApiError(403, "Official branding elements are locked by your institution and cannot be moved, changed or removed.");
      }
    }
  }

  const layers = body.layers.map((l) => ({ id: l.id, type: l.type, name: l.name, role: l.role ?? null, locked: l.locked ?? false, props: l.props }));
  const { version, oldThumb } = await sql.begin(async (tx) => {
    const [prev] = await tx<{ thumbnail_path: string | null }[]>`select thumbnail_path from poster_designs where id = ${id}`;
    const [{ v }] = await tx<{ v: number }[]>`select public.save_design_layers(${id}, ${layers as never}::jsonb, ${body.expectedVersion ?? null}) as v`;
    await tx`update poster_designs set thumbnail_url = null, thumbnail_path = null where id = ${id}`;
    return { version: v, oldThumb: prev?.thumbnail_path ?? null };
  });
  if (oldThumb) await removeFiles([oldThumb]);
  await logActivity({ organizationId: access.organization_id, actorId: user.id, action: "design.edited", entityType: "poster_design", entityId: id, metadata: { version } });
  return ok({ version, layers: await loadLayers(sql, id) });
});
