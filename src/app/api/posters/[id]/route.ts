import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canReviewProject, hasRole } from "@/lib/auth/permissions";
import { projectUpdateSchema } from "@/lib/validation/schemas";
import { canPublishDirectly } from "@/modules/approval/workflow";
import { getPosterDetail } from "@/modules/posters/queries";
import type { PosterStatus } from "@/types/database";

type Ctx = RouteContext<"/api/posters/[id]">;

export const GET = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const detail = await getPosterDetail(supabase, id);
  if (!detail) throw new ApiError(404, "Poster not found.");
  const p = detail.project;
  return ok({
    ...detail,
    permissions: {
      canReview: canReviewProject(user, p),
      canEdit: p.created_by === user.id || canReviewProject(user, p) || hasRole(user, "designer", p.organization_id),
      canDelete: p.created_by === user.id || hasRole(user, "university_admin", p.organization_id),
      isOwner: p.created_by === user.id,
    },
  });
});

export const PUT = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, projectUpdateSchema);
  const { data: project, error } = await supabase.from("poster_projects").select("*, organization:organizations(approval_required)").eq("id", id).maybeSingle();
  dbError(error);
  if (!project) throw new ApiError(404, "Poster not found.");

  if (body.is_official !== undefined && !canReviewProject(user, project)) throw new ApiError(403, "Only reviewers can mark official designs.");
  if (body.is_official && !["approved", "published"].includes(project.status)) throw new ApiError(400, "Only approved posters can be marked official.");
  if (body.status === "published") {
    const approvalRequired = (project.organization as { approval_required: boolean } | null)?.approval_required ?? false;
    if (!canPublishDirectly(project.status as PosterStatus, approvalRequired)) throw new ApiError(400, approvalRequired ? "This organization requires approval before publishing." : "This poster cannot be published from its current status.");
  }
  if (body.selected_design_id) {
    const { data: d } = await supabase.from("poster_designs").select("id").eq("id", body.selected_design_id).eq("project_id", id).maybeSingle();
    if (!d) throw new ApiError(400, "That design does not belong to this poster.");
  }

  const { data, error: upErr } = await supabase.from("poster_projects").update(body).eq("id", id).select().maybeSingle();
  dbError(upErr, "Could not update the poster.");
  if (!data) throw new ApiError(403, "You cannot edit this poster.");
  await logActivity(supabase, { organizationId: project.organization_id, actorId: user.id, action: body.status === "published" ? "poster.published" : "poster.updated", entityType: "poster_project", entityId: id, metadata: body });
  return ok(data);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const { data: project } = await supabase.from("poster_projects").select("id, organization_id, title").eq("id", id).maybeSingle();
  if (!project) throw new ApiError(404, "Poster not found.");
  const { error, count } = await supabase.from("poster_projects").delete({ count: "exact" }).eq("id", id);
  dbError(error, "Could not delete the poster.");
  if (!count) throw new ApiError(403, "You cannot delete this poster.");
  await logActivity(supabase, { organizationId: project.organization_id, actorId: user.id, action: "poster.deleted", entityType: "poster_project", entityId: id, metadata: { title: project.title } });
  return ok({ deleted: true });
});
