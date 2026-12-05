import { z } from "zod";
import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { canReviewProject, hasRole } from "@/lib/auth/permissions";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { storeFile } from "@/lib/storage/assets";
import { aspectFor, buildArtworkPrompt } from "@/modules/ai/artwork";
import { estimateCost, resolveImage } from "@/modules/ai/providers";
import { withRetry } from "@/modules/ai/retry";
import { loadAiSettings } from "@/modules/ai/settings";
import type { DesignSpec } from "@/types/poster";

export const maxDuration = 180;

const schema = z.object({ designId: z.string().uuid(), direction: z.string().trim().max(300).optional() });

/** Generate a fresh AI background for an existing design (used by the editor's background replacement). */
export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, schema);
  if (!hasServiceRole()) throw new ApiError(503, "Artwork generation needs SUPABASE_SERVICE_ROLE_KEY on the server.");

  const { data: design, error } = await supabase
    .from("poster_designs")
    .select("id, project_id, organization_id, width, height, design_spec, project:poster_projects(organization_id, school_id, department_id, created_by, status)")
    .eq("id", body.designId)
    .maybeSingle();
  dbError(error);
  if (!design) throw new ApiError(404, "Design not found.");
  const project = design.project as unknown as { organization_id: string; school_id: string | null; department_id: string | null; created_by: string; status: string };
  const canEdit = project.created_by === user.id || canReviewProject(user, project) || hasRole(user, "designer", project.organization_id);
  if (!canEdit) throw new ApiError(403, "You cannot edit this design.");

  await enforceRateLimit(`artwork:${user.id}`, 12, 3600);
  const admin = createAdminClient();
  const settings = await loadAiSettings(admin, design.organization_id);
  const provider = resolveImage(settings);
  if (!provider) throw new ApiError(503, "No image generation provider is configured (demo mode). Upload a background image instead.");

  const spec = design.design_spec as unknown as DesignSpec;
  let prompt = buildArtworkPrompt(spec, spec.brief);
  if (body.direction) prompt += ` Additional direction from the editor (decorative only, still no text or people): ${body.direction.replace(/[<>]/g, "")}.`;

  const started = new Date().toISOString();
  try {
    const result = await withRetry(() => provider.generate(prompt, aspectFor(design.width, design.height)), { attempts: 3 });
    const stored = await storeFile(design.organization_id, "artwork", result.bytes, result.mimeType);
    await admin.from("uploaded_assets").insert({ organization_id: design.organization_id, project_id: design.project_id, uploaded_by: user.id, kind: "artwork", storage_path: stored.path, public_url: stored.publicUrl, mime_type: result.mimeType, size_bytes: result.bytes.byteLength });
    const cost = estimateCost({ images: 1 });
    await admin.from("poster_generations").insert({ project_id: design.project_id, organization_id: design.organization_id, requested_by: user.id, status: "succeeded", progress: 100, stage: "Background regenerated", concept_count: 1, mode: "ai", image_provider: `${provider.id}:${provider.model}`, usage: { images: 1 }, cost_usd: cost, started_at: started, completed_at: new Date().toISOString() });
    await logActivity(supabase, { organizationId: design.organization_id, actorId: user.id, action: "design.artwork_regenerated", entityType: "poster_design", entityId: design.id, metadata: { provider: provider.id, cost } });
    return ok({ url: stored.publicUrl });
  } catch (err) {
    await admin.from("poster_generations").insert({ project_id: design.project_id, organization_id: design.organization_id, requested_by: user.id, status: "failed", progress: 100, stage: "Background regeneration failed", concept_count: 1, mode: "ai", image_provider: `${provider.id}:${provider.model}`, error: (err as Error).message.slice(0, 500), started_at: started, completed_at: new Date().toISOString() });
    throw new ApiError(502, `The image provider failed: ${(err as Error).message}`);
  }
});
