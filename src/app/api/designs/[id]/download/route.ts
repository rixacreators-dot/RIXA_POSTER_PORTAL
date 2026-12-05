import { z } from "zod";
import { dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";

const schema = z.object({ format: z.enum(["png", "jpg", "pdf"]), scale: z.number().min(0.25).max(8) });

/** Record an export (exports render client-side from the editable layers). */
export const POST = withApi(async (req, ctx: RouteContext<"/api/designs/[id]/download">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, schema);
  const { error } = await supabase.rpc("record_design_download", { p_design_id: id });
  dbError(error, "Could not record the download.");
  const { data: design } = await supabase.from("poster_designs").select("organization_id, project_id").eq("id", id).maybeSingle();
  await logActivity(supabase, { organizationId: design?.organization_id ?? null, actorId: user.id, action: "design.exported", entityType: "poster_design", entityId: id, metadata: { ...body, projectId: design?.project_id } });
  return ok({ recorded: true });
});
