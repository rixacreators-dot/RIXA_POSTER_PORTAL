import { ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { decisionSchema } from "@/lib/validation/schemas";
import { approve } from "@/modules/approval/service";

export const POST = withApi(async (req, ctx: RouteContext<"/api/posters/[id]/approve">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, decisionSchema);
  return ok(await approve(supabase, user, id, body.note, body.markOfficial));
});
