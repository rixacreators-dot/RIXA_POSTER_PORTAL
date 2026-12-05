import { ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { submitSchema } from "@/lib/validation/schemas";
import { submitForReview } from "@/modules/approval/service";

export const POST = withApi(async (req, ctx: RouteContext<"/api/posters/[id]/submit">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, submitSchema);
  return ok(await submitForReview(supabase, user, id, body.designId, body.note));
});
