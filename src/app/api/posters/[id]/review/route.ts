import { ok, requireApiUser, withApi } from "@/lib/api/http";
import { startReview } from "@/modules/approval/service";

export const POST = withApi(async (_req, ctx: RouteContext<"/api/posters/[id]/review">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  return ok(await startReview(supabase, user, id));
});
