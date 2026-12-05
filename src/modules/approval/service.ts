import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, dbError } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canReviewProject, type SessionUser } from "@/lib/auth/permissions";
import type { PosterStatus } from "@/types/database";
import { canTransition } from "./workflow";

async function loadProject(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase.from("poster_projects").select("id, organization_id, school_id, department_id, created_by, status, title, selected_design_id").eq("id", id).maybeSingle();
  dbError(error);
  if (!data) throw new ApiError(404, "Poster not found.");
  return data as { id: string; organization_id: string; school_id: string | null; department_id: string | null; created_by: string; status: PosterStatus; title: string; selected_design_id: string | null };
}

function ensure(from: PosterStatus, to: PosterStatus) {
  if (!canTransition(from, to)) throw new ApiError(409, `A poster that is "${from.replace("_", " ")}" cannot be moved to "${to.replace("_", " ")}".`);
}

async function setStatus(supabase: SupabaseClient, id: string, patch: Record<string, unknown>) {
  const { data, error } = await supabase.from("poster_projects").update(patch).eq("id", id).select("id, status").maybeSingle();
  dbError(error, "Could not update the poster status.");
  if (!data) throw new ApiError(403, "You do not have permission to change this poster.");
}

async function openRequest(supabase: SupabaseClient, projectId: string) {
  const { data } = await supabase
    .from("approval_requests")
    .select("id")
    .eq("project_id", projectId)
    .in("status", ["pending", "under_review"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id as string | undefined;
}

export async function submitForReview(supabase: SupabaseClient, user: SessionUser, projectId: string, designId?: string, note?: string | null) {
  const p = await loadProject(supabase, projectId);
  if (p.created_by !== user.id && !canReviewProject(user, p)) throw new ApiError(403, "Only the poster's creator can submit it for review.");
  ensure(p.status, "submitted");
  const chosen = designId ?? p.selected_design_id;
  if (!chosen) throw new ApiError(400, "Select a design concept before submitting for review.");
  const { data: design } = await supabase.from("poster_designs").select("id").eq("id", chosen).eq("project_id", projectId).maybeSingle();
  if (!design) throw new ApiError(400, "That design does not belong to this poster.");

  await setStatus(supabase, projectId, { status: "submitted", selected_design_id: chosen });
  const { data: request, error } = await supabase
    .from("approval_requests")
    .insert({ project_id: projectId, organization_id: p.organization_id, design_id: chosen, requested_by: user.id, status: "pending", decision_note: note ?? null })
    .select("id")
    .single();
  dbError(error, "Could not create the approval request.");
  if (note) await supabase.from("approval_comments").insert({ approval_request_id: request!.id, project_id: projectId, organization_id: p.organization_id, author_id: user.id, body: note });
  await logActivity(supabase, { organizationId: p.organization_id, actorId: user.id, action: "poster.submitted", entityType: "poster_project", entityId: projectId, metadata: { designId: chosen } });
  return { status: "submitted" as const, requestId: request!.id };
}

export async function startReview(supabase: SupabaseClient, user: SessionUser, projectId: string) {
  const p = await loadProject(supabase, projectId);
  if (!canReviewProject(user, p)) throw new ApiError(403, "You are not a reviewer for this poster.");
  ensure(p.status, "under_review");
  await setStatus(supabase, projectId, { status: "under_review" });
  const reqId = await openRequest(supabase, projectId);
  if (reqId) await supabase.from("approval_requests").update({ status: "under_review", reviewer_id: user.id }).eq("id", reqId);
  await logActivity(supabase, { organizationId: p.organization_id, actorId: user.id, action: "poster.review_started", entityType: "poster_project", entityId: projectId });
  return { status: "under_review" as const };
}

export async function approve(supabase: SupabaseClient, user: SessionUser, projectId: string, note?: string | null, markOfficial?: boolean) {
  const p = await loadProject(supabase, projectId);
  if (!canReviewProject(user, p)) throw new ApiError(403, "You are not a reviewer for this poster.");
  ensure(p.status, "approved");
  await setStatus(supabase, projectId, { status: "approved", is_official: Boolean(markOfficial) });
  const reqId = await openRequest(supabase, projectId);
  if (reqId) {
    const { error } = await supabase.from("approval_requests").update({ status: "approved", reviewer_id: user.id, decision_note: note ?? null, decided_at: new Date().toISOString() }).eq("id", reqId);
    dbError(error);
  }
  if (note) await supabase.from("approval_comments").insert({ approval_request_id: reqId ?? null, project_id: projectId, organization_id: p.organization_id, author_id: user.id, body: note });
  await logActivity(supabase, { organizationId: p.organization_id, actorId: user.id, action: "poster.approved", entityType: "poster_project", entityId: projectId, metadata: { official: Boolean(markOfficial) } });
  return { status: "approved" as const };
}

export async function reject(supabase: SupabaseClient, user: SessionUser, projectId: string, note: string, requestChanges: boolean) {
  const p = await loadProject(supabase, projectId);
  if (!canReviewProject(user, p)) throw new ApiError(403, "You are not a reviewer for this poster.");
  ensure(p.status, "rejected");
  await setStatus(supabase, projectId, { status: "rejected", is_official: false });
  const reqId = await openRequest(supabase, projectId);
  if (reqId) {
    const { error } = await supabase
      .from("approval_requests")
      .update({ status: requestChanges ? "changes_requested" : "rejected", reviewer_id: user.id, decision_note: note, decided_at: new Date().toISOString() })
      .eq("id", reqId);
    dbError(error);
  }
  await supabase.from("approval_comments").insert({ approval_request_id: reqId ?? null, project_id: projectId, organization_id: p.organization_id, author_id: user.id, body: note, is_revision_request: requestChanges });
  await logActivity(supabase, { organizationId: p.organization_id, actorId: user.id, action: requestChanges ? "poster.changes_requested" : "poster.rejected", entityType: "poster_project", entityId: projectId });
  return { status: "rejected" as const };
}
