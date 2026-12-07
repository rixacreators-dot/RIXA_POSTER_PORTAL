import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canEditProject, canReviewProject, canViewProject, hasRole, type ProjectAccess, type SessionUser } from "@/lib/auth/permissions";
import { definedKeys, loadProjectAccess } from "@/lib/db/helpers";
import { removeFiles } from "@/lib/storage/assets";
import { projectUpdateSchema } from "@/lib/validation/schemas";
import { canPublishDirectly } from "@/modules/approval/workflow";
import { getPosterDetail } from "@/modules/posters/queries";
import type { PosterStatus } from "@/types/database";

type Ctx = RouteContext<"/api/posters/[id]">;

const canDelete = (user: SessionUser, p: ProjectAccess) => p.created_by === user.id || hasRole(user, "university_admin", p.organization_id);

export const GET = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  const detail = await getPosterDetail(sql, id);
  const p = detail?.project as (ProjectAccess & Record<string, unknown>) | undefined;
  if (!detail || !p || !canViewProject(user, p)) throw new ApiError(404, "Poster not found.");
  return ok({
    ...detail,
    permissions: { canReview: canReviewProject(user, p), canEdit: canEditProject(user, p), canDelete: canDelete(user, p), isOwner: p.created_by === user.id },
  });
});

export const PUT = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, projectUpdateSchema);
  const project = await loadProjectAccess(sql, id);
  if (!canViewProject(user, project)) throw new ApiError(404, "Poster not found.");
  if (!canEditProject(user, project)) throw new ApiError(403, "You cannot edit this poster.");

  if (body.is_official !== undefined && !canReviewProject(user, project)) throw new ApiError(403, "Only reviewers can mark official designs.");
  if (body.is_official && !["approved", "published"].includes(project.status)) throw new ApiError(400, "Only approved posters can be marked official.");
  if (body.status && body.status !== project.status) {
    if (body.status === "published") {
      const [{ approval_required }] = await sql<{ approval_required: boolean }[]>`select approval_required from organizations where id = ${project.organization_id}`;
      if (!canPublishDirectly(project.status as PosterStatus, approval_required)) throw new ApiError(400, approval_required ? "This organization requires approval before publishing." : "This poster cannot be published from its current status.");
    } else if (["submitted", "under_review"].includes(project.status)) {
      throw new ApiError(400, "This poster is in review; its status changes through the approval workflow.");
    }
  }
  if (body.selected_design_id) {
    const [d] = await sql`select 1 from poster_designs where id = ${body.selected_design_id} and project_id = ${id}`;
    if (!d) throw new ApiError(400, "That design does not belong to this poster.");
  }
  const keys = definedKeys(body);
  if (keys.length === 0) throw new ApiError(400, "Nothing to update.");
  const [row] = await sql`update poster_projects set ${sql(body, keys)} where id = ${id} returning *`;
  await logActivity({ organizationId: project.organization_id, actorId: user.id, action: body.status === "published" ? "poster.published" : "poster.updated", entityType: "poster_project", entityId: id, metadata: { ...body, title: project.title } });
  return ok(row);
});

export const DELETE = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  const project = await loadProjectAccess(sql, id);
  if (!canViewProject(user, project)) throw new ApiError(404, "Poster not found.");
  if (!canDelete(user, project)) throw new ApiError(403, "You cannot delete this poster.");
  const files = await sql.begin(async (tx) => {
    const thumbs = await tx<{ path: string }[]>`select thumbnail_path as path from poster_designs where project_id = ${id} and thumbnail_path is not null`;
    await tx`delete from poster_projects where id = ${id}`;
    return thumbs.map((t) => t.path);
  });
  if (files.length) await removeFiles(files);
  await logActivity({ organizationId: project.organization_id, actorId: user.id, action: "poster.deleted", entityType: "poster_project", entityId: id, metadata: { title: project.title } });
  return ok({ deleted: true });
});
