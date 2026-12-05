import { dbError, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";

/** Audit log (RLS: own actions, plus org admins / deans / HODs for their organization). */
export const GET = withApi(async (req) => {
  const { supabase } = await requireApiUser();
  const sp = searchParams(req);
  const page = Math.max(1, Number(sp.get("page") ?? 1));
  const pageSize = 50;
  let q = supabase.from("activity_logs").select("*", { count: "exact" }).order("created_at", { ascending: false });
  const org = sp.get("organizationId");
  const action = sp.get("action");
  if (org) q = q.eq("organization_id", org);
  if (action) q = q.ilike("action", `${action.replace(/[%_]/g, "")}%`);
  const { data, count, error } = await q.range((page - 1) * pageSize, page * pageSize - 1);
  dbError(error);
  const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: people } = actorIds.length ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name || p.email]));
  return ok({ items: (data ?? []).map((r) => ({ ...r, actor: r.actor_id ? names.get(r.actor_id) ?? "User" : "System" })), total: count ?? 0, page, pageSize });
});
