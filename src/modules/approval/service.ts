import "server-only";
import { ApiError } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canReviewProject, type SessionUser } from "@/lib/auth/permissions";
import type { Queryable, Sql } from "@/lib/db";
import { loadProjectAccess } from "@/lib/db/helpers";
import type { PosterStatus } from "@/types/database";
import { canTransition } from "./workflow";

function ensure(from: string, to: PosterStatus) {
  if (!canTransition(from as PosterStatus, to)) throw new ApiError(409, `A poster that is "${from.replace("_", " ")}" cannot be moved to "${to.replace("_", " ")}".`);
}

async function openRequest(sql: Queryable, projectId: string) {
  const [row] = await sql<{ id: string }[]>`
    select id from approval_requests where project_id = ${projectId} and status in ('pending', 'under_review')
    order by created_at desc limit 1`;
  return row?.id;
}

export async function submitForReview(sql: Sql, user: SessionUser, projectId: string, designId?: string, note?: string | null) {
  const p = await loadProjectAccess(sql, projectId);
  if (p.created_by !== user.id && !canReviewProject(user, p)) throw new ApiError(403, "Only the poster's creator can submit it for review.");
  ensure(p.status, "submitted");
  const chosen = designId ?? p.selected_design_id;
  if (!chosen) throw new ApiError(400, "Select a design concept before submitting for review.");
  const [design] = await sql`select id from poster_designs where id = ${chosen} and project_id = ${projectId}`;
  if (!design) throw new ApiError(400, "That design does not belong to this poster.");

  const requestId = await sql.begin(async (tx) => {
    await tx`update poster_projects set status = 'submitted', selected_design_id = ${chosen} where id = ${projectId}`;
    const [req] = await tx<{ id: string }[]>`
      insert into approval_requests (project_id, organization_id, design_id, requested_by, status, note)
      values (${projectId}, ${p.organization_id}, ${chosen}, ${user.id}, 'pending', ${note ?? null}) returning id`;
    if (note) await tx`insert into approval_comments (approval_request_id, project_id, organization_id, author_id, body) values (${req.id}, ${projectId}, ${p.organization_id}, ${user.id}, ${note})`;
    return req.id;
  });
  await logActivity({ organizationId: p.organization_id, actorId: user.id, action: "poster.submitted", entityType: "poster_project", entityId: projectId, metadata: { designId: chosen, title: p.title } });
  return { status: "submitted" as const, requestId };
}

export async function startReview(sql: Sql, user: SessionUser, projectId: string) {
  const p = await loadProjectAccess(sql, projectId);
  if (!canReviewProject(user, p)) throw new ApiError(403, "You are not a reviewer for this poster.");
  ensure(p.status, "under_review");
  await sql.begin(async (tx) => {
    await tx`update poster_projects set status = 'under_review' where id = ${projectId}`;
    const reqId = await openRequest(tx, projectId);
    if (reqId) await tx`update approval_requests set status = 'under_review', reviewer_id = ${user.id} where id = ${reqId}`;
  });
  await logActivity({ organizationId: p.organization_id, actorId: user.id, action: "poster.review_started", entityType: "poster_project", entityId: projectId, metadata: { title: p.title } });
  return { status: "under_review" as const };
}

export async function approve(sql: Sql, user: SessionUser, projectId: string, note?: string | null, markOfficial?: boolean) {
  const p = await loadProjectAccess(sql, projectId);
  if (!canReviewProject(user, p)) throw new ApiError(403, "You are not a reviewer for this poster.");
  ensure(p.status, "approved");
  await sql.begin(async (tx) => {
    await tx`update poster_projects set status = 'approved', is_official = ${Boolean(markOfficial)} where id = ${projectId}`;
    const reqId = await openRequest(tx, projectId);
    if (reqId) await tx`update approval_requests set status = 'approved', reviewer_id = ${user.id}, decision_note = ${note ?? null}, decided_at = now() where id = ${reqId}`;
    if (note) await tx`insert into approval_comments (approval_request_id, project_id, organization_id, author_id, body) values (${reqId ?? null}, ${projectId}, ${p.organization_id}, ${user.id}, ${note})`;
  });
  await logActivity({ organizationId: p.organization_id, actorId: user.id, action: "poster.approved", entityType: "poster_project", entityId: projectId, metadata: { official: Boolean(markOfficial), title: p.title } });
  return { status: "approved" as const };
}

export async function reject(sql: Sql, user: SessionUser, projectId: string, note: string, requestChanges: boolean) {
  const p = await loadProjectAccess(sql, projectId);
  if (!canReviewProject(user, p)) throw new ApiError(403, "You are not a reviewer for this poster.");
  ensure(p.status, "rejected");
  await sql.begin(async (tx) => {
    await tx`update poster_projects set status = 'rejected', is_official = false where id = ${projectId}`;
    const reqId = await openRequest(tx, projectId);
    if (reqId) await tx`update approval_requests set status = ${requestChanges ? "changes_requested" : "rejected"}, reviewer_id = ${user.id}, decision_note = ${note}, decided_at = now() where id = ${reqId}`;
    await tx`insert into approval_comments (approval_request_id, project_id, organization_id, author_id, body, is_revision_request) values (${reqId ?? null}, ${projectId}, ${p.organization_id}, ${user.id}, ${note}, ${requestChanges})`;
  });
  await logActivity({ organizationId: p.organization_id, actorId: user.id, action: requestChanges ? "poster.changes_requested" : "poster.rejected", entityType: "poster_project", entityId: projectId, metadata: { title: p.title } });
  return { status: "rejected" as const };
}
