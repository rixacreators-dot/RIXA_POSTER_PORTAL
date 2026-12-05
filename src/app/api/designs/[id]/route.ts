import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canReviewProject, hasRole } from "@/lib/auth/permissions";
import { designSaveSchema } from "@/lib/validation/schemas";
import { rowsToLayers } from "@/modules/posters/queries";
import type { PosterLayerRow } from "@/types/database";

type Ctx = RouteContext<"/api/designs/[id]">;

const BRANDING_ROLES = new Set(["official_logo", "school_logo", "department_logo", "organization_name"]);
const stable = (v: unknown): string => JSON.stringify(v, (_k, val) => (val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val));

/** Design with its ordered, renderer-agnostic layers. */
export const GET = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const { data: design, error } = await supabase
    .from("poster_designs")
    .select("*, project:poster_projects(id, title, status, organization_id, school_id, department_id, created_by, organization:organizations(branding_locked, name))")
    .eq("id", id)
    .maybeSingle();
  dbError(error);
  if (!design) throw new ApiError(404, "Design not found.");
  const { data: rows, error: lErr } = await supabase.from("poster_layers").select("*").eq("design_id", id).order("layer_order");
  dbError(lErr);
  const { data: fav } = await supabase.from("favorites").select("id").eq("design_id", id).eq("user_id", user.id).maybeSingle();
  const project = design.project as { organization_id: string; school_id: string | null; department_id: string | null; created_by: string; status: string; organization: { branding_locked: boolean } | null };
  const isBrandAdmin = hasRole(user, "university_admin", project.organization_id);
  return ok({
    design,
    layers: rowsToLayers((rows ?? []) as PosterLayerRow[]),
    favorite: Boolean(fav),
    permissions: {
      canEdit: project.created_by === user.id || canReviewProject(user, project) || (hasRole(user, "designer", project.organization_id) && ["approved", "published"].includes(project.status)),
      canUnlockBranding: isBrandAdmin || !project.organization?.branding_locked,
    },
  });
});

/** Save editor changes atomically (optimistic version check, branding lock enforced). */
export const PUT = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, designSaveSchema);

  const { data: design } = await supabase.from("poster_designs").select("id, project_id, organization_id, version, project:poster_projects(organization:organizations(branding_locked))").eq("id", id).maybeSingle();
  if (!design) throw new ApiError(404, "Design not found.");
  const brandingLocked = (design.project as unknown as { organization: { branding_locked: boolean } | null } | null)?.organization?.branding_locked ?? true;

  if (brandingLocked && !hasRole(user, "university_admin", design.organization_id)) {
    const { data: locked } = await supabase.from("poster_layers").select("id, role, props, locked").eq("design_id", id).eq("locked", true);
    for (const row of locked ?? []) {
      if (!row.role || !BRANDING_ROLES.has(row.role)) continue;
      const next = body.layers.find((l) => l.id === row.id);
      if (!next || !next.locked || stable(next.props) !== stable(row.props)) {
        throw new ApiError(403, "Official branding elements are locked by your institution and cannot be moved, changed or removed.");
      }
    }
  }

  const layers = body.layers.map((l) => ({ type: l.type, name: l.name, role: l.role ?? null, locked: l.locked ?? false, props: l.props }));
  const { data: version, error } = await supabase.rpc("save_design_layers", { p_design_id: id, p_layers: layers, p_expected_version: body.expectedVersion ?? null });
  if (error?.code === "40001") throw new ApiError(409, "This design was changed elsewhere. Reload to get the latest version.");
  dbError(error, "Could not save the design.");

  await supabase.from("poster_designs").update({ thumbnail_url: null }).eq("id", id);
  await logActivity(supabase, { organizationId: design.organization_id, actorId: user.id, action: "design.edited", entityType: "poster_design", entityId: id, metadata: { version } });
  const { data: rows } = await supabase.from("poster_layers").select("*").eq("design_id", id).order("layer_order");
  return ok({ version, layers: rowsToLayers((rows ?? []) as PosterLayerRow[]) });
});
