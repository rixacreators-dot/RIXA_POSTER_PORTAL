import { assertUuid, ok, requireApiUser, withApi } from "@/lib/api/http";
import { startReview } from "@/modules/approval/service";

export const POST = withApi(async (_req, ctx: RouteContext<"/api/posters/[id]/review">) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  return ok(await startReview(sql, user, id));
});
