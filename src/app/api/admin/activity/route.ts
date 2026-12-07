import { ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";

/** Audit log: your own actions, plus everything in organizations where you are an admin, dean or HOD (super admins see all). */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const sp = searchParams(req);
  const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));
  const pageSize = 50;
  const org = sp.get("organizationId");
  const action = sp.get("action")?.replace(/[%_\\]/g, "").slice(0, 60);
  const reviewOrgs = [...new Set(user.roles.filter((r) => ["university_admin", "dean", "hod"].includes(r.role) && r.organization_id).map((r) => r.organization_id as string))];

  const where = sql`
    where true
    ${user.isSuperAdmin ? sql`` : sql`and (a.actor_id = ${user.id} or a.organization_id = any(${reviewOrgs}::uuid[]))`}
    ${org ? sql`and a.organization_id = ${org}::uuid` : sql``}
    ${action ? sql`and a.action ilike ${action + "%"}` : sql``}`;
  const [items, [{ total }]] = await Promise.all([
    sql`
      select a.*, case when a.actor_id is null then 'System' else coalesce(nullif(u.full_name, ''), u.email, 'User') end as actor
      from activity_logs a left join users u on u.id = a.actor_id
      ${where}
      order by a.created_at desc limit ${pageSize} offset ${(page - 1) * pageSize}`,
    sql<{ total: number }[]>`select count(*)::int as total from activity_logs a ${where}`,
  ]);
  return ok({ items, total, page, pageSize });
});
