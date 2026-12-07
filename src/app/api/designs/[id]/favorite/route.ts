import { ApiError, assertUuid, ok, requireApiUser, withApi } from "@/lib/api/http";
import { canViewProject } from "@/lib/auth/permissions";
import { loadDesignAccess } from "@/lib/db/helpers";

/** Toggle the design in the caller's favourites. */
export const POST = withApi(async (_req, ctx: RouteContext<"/api/designs/[id]/favorite">) => {
  const id = assertUuid((await ctx.params).id, "Design");
  const { user, sql } = await requireApiUser();
  const design = await loadDesignAccess(sql, id);
  if (!canViewProject(user, design)) throw new ApiError(404, "Design not found.");
  const removed = await sql`delete from favorites where design_id = ${id} and user_id = ${user.id}`;
  if (removed.count) return ok({ favorite: false });
  await sql`insert into favorites (design_id, user_id) values (${id}, ${user.id}) on conflict do nothing`;
  return ok({ favorite: true });
});
