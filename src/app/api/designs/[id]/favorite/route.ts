import { ApiError, dbError, ok, requireApiUser, withApi } from "@/lib/api/http";

/** Toggle the design in the caller's favourites. */
export const POST = withApi(async (_req, ctx: RouteContext<"/api/designs/[id]/favorite">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  const { data: design } = await supabase.from("poster_designs").select("id").eq("id", id).maybeSingle();
  if (!design) throw new ApiError(404, "Design not found.");
  const { data: existing } = await supabase.from("favorites").select("id").eq("design_id", id).eq("user_id", user.id).maybeSingle();
  if (existing) {
    const { error } = await supabase.from("favorites").delete().eq("id", existing.id);
    dbError(error);
    return ok({ favorite: false });
  }
  const { error } = await supabase.from("favorites").insert({ design_id: id, user_id: user.id });
  dbError(error);
  return ok({ favorite: true });
});
