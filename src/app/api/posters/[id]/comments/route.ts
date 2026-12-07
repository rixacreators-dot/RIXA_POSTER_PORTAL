import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { canReviewProject, canViewProject } from "@/lib/auth/permissions";
import { loadProjectAccess } from "@/lib/db/helpers";
import { commentSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/posters/[id]/comments">;

export const GET = withApi(async (_req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  const project = await loadProjectAccess(sql, id);
  if (!canViewProject(user, project)) throw new ApiError(404, "Poster not found.");
  return ok(await sql`select * from approval_comments where project_id = ${id} order by created_at`);
});

export const POST = withApi(async (req, ctx: Ctx) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  await enforceRateLimit(`comment:${user.id}`, 60, 600);
  const body = await parseBody(req, commentSchema);
  const project = await loadProjectAccess(sql, id);
  if (!canViewProject(user, project)) throw new ApiError(404, "Poster not found.");
  if (body.isRevisionRequest && !canReviewProject(user, project)) throw new ApiError(403, "Only reviewers can request revisions.");
  const [row] = await sql`
    insert into approval_comments (project_id, organization_id, author_id, body, is_revision_request, approval_request_id)
    values (${id}, ${project.organization_id}, ${user.id}, ${body.body}, ${body.isRevisionRequest},
            (select id from approval_requests where project_id = ${id} order by created_at desc limit 1))
    returning *`;
  return ok(row, { status: 201 });
});
