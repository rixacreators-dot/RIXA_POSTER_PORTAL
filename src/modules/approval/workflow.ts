import type { PosterStatus } from "@/types/database";

/**
 * Poster status machine.
 *   draft → generated → submitted → under_review → approved → published
 *                                   ↘ rejected → (edit) → submitted
 */
const TRANSITIONS: Record<PosterStatus, PosterStatus[]> = {
  draft: ["generated"],
  generated: ["submitted", "published"],
  submitted: ["under_review", "approved", "rejected"],
  under_review: ["approved", "rejected"],
  approved: ["published", "submitted"],
  rejected: ["submitted", "generated"],
  published: ["submitted"],
};

export function canTransition(from: PosterStatus, to: PosterStatus) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: PosterStatus, to: PosterStatus) {
  if (!canTransition(from, to)) {
    throw new Error(`A poster that is "${from.replace("_", " ")}" cannot move to "${to.replace("_", " ")}".`);
  }
}

/** Publishing directly (without review) is allowed only when the organization does not require approval. */
export function canPublishDirectly(status: PosterStatus, approvalRequired: boolean) {
  if (status === "approved") return true;
  return !approvalRequired && status === "generated";
}
