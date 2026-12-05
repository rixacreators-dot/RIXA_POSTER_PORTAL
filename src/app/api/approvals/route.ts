import { dbError, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { canReviewProject } from "@/lib/auth/permissions";

/** Review queue: posters awaiting a decision that the caller is allowed to review. */
export const GET = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const status = searchParams(req).get("status") ?? "open";
  let query = supabase
    .from("poster_projects")
    .select("id, title, status, organization_id, school_id, department_id, created_by, selected_design_id, updated_at, organization:organizations(name), school:schools(name), department:departments(name), content:poster_content(person_name, achievement_title)")
    .order("updated_at", { ascending: true })
    .limit(200);
  query = status === "open" ? query.in("status", ["submitted", "under_review"]) : query.in("status", ["approved", "rejected", "published"]);
  const { data, error } = await query;
  dbError(error);
  const items = (data ?? []).filter((p) => canReviewProject(user, p));
  const designIds = items.map((p) => p.selected_design_id).filter(Boolean) as string[];
  const { data: designs } = designIds.length ? await supabase.from("poster_designs").select("id, thumbnail_url, width, height").in("id", designIds) : { data: [] };
  const creators = [...new Set(items.map((p) => p.created_by))];
  const { data: people } = creators.length ? await supabase.from("profiles").select("id, full_name, email").in("id", creators) : { data: [] };
  return ok(
    items.map((p) => ({
      ...p,
      cover: (designs ?? []).find((d) => d.id === p.selected_design_id) ?? null,
      creator: (people ?? []).find((x) => x.id === p.created_by)?.full_name ?? "User",
    })),
  );
});
