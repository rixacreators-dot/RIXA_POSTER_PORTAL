import { assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { submitSchema } from "@/lib/validation/schemas";
import { submitForReview } from "@/modules/approval/service";

export const POST = withApi(async (req, ctx: RouteContext<"/api/posters/[id]/submit">) => {
  const id = assertUuid((await ctx.params).id, "Poster");
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, submitSchema);
  return ok(await submitForReview(sql, user, id, body.designId, body.note));
});
