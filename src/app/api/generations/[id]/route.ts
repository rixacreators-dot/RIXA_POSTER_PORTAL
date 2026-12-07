import { ApiError, assertUuid, ok, requireApiUser, withApi } from "@/lib/api/http";
import { canViewProject } from "@/lib/auth/permissions";
import { loadProjectAccess } from "@/lib/db/helpers";

const STALE_MS = 6 * 60 * 1000;

/** Generation job status (progress, stage, warnings, and the designs once finished). */
export const GET = withApi(async (_req, ctx: RouteContext<"/api/generations/[id]">) => {
  const id = assertUuid((await ctx.params).id, "Generation");
  const { user, sql } = await requireApiUser();
  const [job] = await sql`select * from poster_generations where id = ${id}`;
  if (!job) throw new ApiError(404, "Generation not found.");
  const project = await loadProjectAccess(sql, job.project_id);
  if (job.requested_by !== user.id && !canViewProject(user, project)) throw new ApiError(404, "Generation not found.");

  // A job whose worker died (platform timeout) must not spin forever.
  if ((job.status === "running" || job.status === "queued") && Date.now() - new Date(job.updated_at).getTime() > STALE_MS) {
    const [updated] = await sql`
      update poster_generations set status = 'failed', stage = 'Timed out', error = 'The generation worker stopped responding. Please try again.', completed_at = now()
      where id = ${id} and status in ('running', 'queued') returning *`;
    if (updated) Object.assign(job, updated);
  }

  const designs =
    job.status === "succeeded" || job.status === "partial"
      ? await sql`select id, name, concept_index, width, height, thumbnail_url, artwork_source, design_spec from poster_designs where generation_id = ${id} order by concept_index`
      : [];
  return ok({ job, designs });
});
