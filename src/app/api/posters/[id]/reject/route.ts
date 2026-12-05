import { ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { rejectSchema } from "@/lib/validation/schemas";
import { reject } from "@/modules/approval/service";

export const POST = withApi(async (req, ctx: RouteContext<"/api/posters/[id]/reject">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, rejectSchema);
  return ok(await reject(supabase, user, id, body.note, body.requestChanges));
});
