import { isUuid, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { getDashboardStats } from "@/modules/analytics/dashboard";

/** Dashboard metrics scoped to what the caller can see (?organizationId= optional). */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const org = searchParams(req).get("organizationId");
  return ok(await getDashboardStats(sql, user, isUuid(org) ? org : null));
});
