import { ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { getDashboardStats } from "@/modules/analytics/dashboard";

/** Dashboard metrics scoped by RLS to what the caller can see (?organizationId= optional). */
export const GET = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const org = searchParams(req).get("organizationId");
  return ok(await getDashboardStats(supabase, user.id, org && /^[0-9a-f-]{36}$/i.test(org) ? org : null));
});
