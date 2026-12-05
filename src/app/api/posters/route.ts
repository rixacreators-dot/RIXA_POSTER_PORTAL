import { dbError, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { listPosters } from "@/modules/posters/queries";

/** List poster projects visible to the caller, with filters and pagination. */
export const GET = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const sp = searchParams(req);
  const uuidOrNull = (v: string | null) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
  const dateOrNull = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  try {
    const result = await listPosters(supabase, {
      organizationId: uuidOrNull(sp.get("organizationId")),
      schoolId: uuidOrNull(sp.get("schoolId")),
      departmentId: uuidOrNull(sp.get("departmentId")),
      status: sp.get("status") || null,
      q: sp.get("q"),
      from: dateOrNull(sp.get("from")),
      to: dateOrNull(sp.get("to")),
      mine: sp.get("mine") === "1",
      favorites: sp.get("favorites") === "1",
      userId: user.id,
      page: Number(sp.get("page") ?? 1),
      pageSize: Number(sp.get("pageSize") ?? 24),
    });
    return ok(result);
  } catch (e) {
    dbError(e as { message: string; code?: string });
    throw e;
  }
});
