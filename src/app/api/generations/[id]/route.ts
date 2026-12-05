import { ApiError, dbError, ok, requireApiUser, withApi } from "@/lib/api/http";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";

const STALE_MS = 6 * 60 * 1000;

/** Generation job status (progress, stage, warnings, and the designs once finished). */
export const GET = withApi(async (_req, ctx: RouteContext<"/api/generations/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireApiUser();
  const { data: job, error } = await supabase.from("poster_generations").select("*").eq("id", id).maybeSingle();
  dbError(error);
  if (!job) throw new ApiError(404, "Generation not found.");

  // A job whose worker died (platform timeout) must not spin forever.
  if ((job.status === "running" || job.status === "queued") && Date.now() - new Date(job.updated_at).getTime() > STALE_MS && hasServiceRole()) {
    const patch = { status: "failed", stage: "Timed out", error: "The generation worker stopped responding. Please try again.", completed_at: new Date().toISOString() };
    await createAdminClient().from("poster_generations").update(patch).eq("id", id).in("status", ["running", "queued"]);
    Object.assign(job, patch);
  }

  let designs: unknown[] = [];
  if (job.status === "succeeded" || job.status === "partial") {
    const { data } = await supabase
      .from("poster_designs")
      .select("id, name, concept_index, width, height, thumbnail_url, artwork_source, design_spec")
      .eq("generation_id", id)
      .order("concept_index");
    designs = data ?? [];
  }
  return ok({ job, designs });
});
