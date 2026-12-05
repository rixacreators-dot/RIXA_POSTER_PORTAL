import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { canReviewProject } from "@/lib/auth/permissions";
import { commentSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/posters/[id]/comments">;

export const GET = withApi(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { supabase } = await requireApiUser();
  const { data, error } = await supabase.from("approval_comments").select("*").eq("project_id", id).order("created_at");
  dbError(error);
  return ok(data ?? []);
});

export const POST = withApi(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  await enforceRateLimit(`comment:${user.id}`, 60, 600);
  const body = await parseBody(req, commentSchema);
  const { data: project } = await supabase.from("poster_projects").select("id, organization_id, school_id, department_id, created_by").eq("id", id).maybeSingle();
  if (!project) throw new ApiError(404, "Poster not found.");
  if (body.isRevisionRequest && !canReviewProject(user, project)) throw new ApiError(403, "Only reviewers can request revisions.");
  const { data: request } = await supabase.from("approval_requests").select("id").eq("project_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("approval_comments")
    .insert({ project_id: id, organization_id: project.organization_id, author_id: user.id, body: body.body, is_revision_request: body.isRevisionRequest, approval_request_id: request?.id ?? null })
    .select()
    .single();
  dbError(error, "Could not post the comment.");
  return ok(data, { status: 201 });
});
