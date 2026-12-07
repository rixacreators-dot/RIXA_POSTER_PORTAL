import { isUuid, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { listPosters } from "@/modules/posters/queries";

const STATUSES = new Set(["draft", "generated", "submitted", "under_review", "approved", "rejected", "published"]);

/** List poster projects visible to the caller, with filters and pagination. */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const sp = searchParams(req);
  const uuidOrNull = (v: string | null) => (isUuid(v) ? v : null);
  const dateOrNull = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const status = sp.get("status");
  return ok(
    await listPosters(sql, {
      organizationId: uuidOrNull(sp.get("organizationId")),
      schoolId: uuidOrNull(sp.get("schoolId")),
      departmentId: uuidOrNull(sp.get("departmentId")),
      status: status && STATUSES.has(status) ? status : null,
      q: sp.get("q"),
      from: dateOrNull(sp.get("from")),
      to: dateOrNull(sp.get("to")),
      mine: sp.get("mine") === "1",
      favorites: sp.get("favorites") === "1",
      userId: user.id,
      page: Number(sp.get("page") ?? 1),
      pageSize: Number(sp.get("pageSize") ?? 24),
    }),
  );
});
