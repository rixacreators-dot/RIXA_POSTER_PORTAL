import { z } from "zod";
import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { canEditProject, canViewProject } from "@/lib/auth/permissions";
import { loadDesignAccess } from "@/lib/db/helpers";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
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
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, schema);
  const design = await loadDesignAccess(sql, body.designId);
  if (!canViewProject(user, design)) throw new ApiError(404, "Design not found.");
  if (!canEditProject(user, design)) throw new ApiError(403, "You cannot edit this design.");
  const [{ width, height }] = await sql<{ width: number; height: number }[]>`select width, height from poster_designs where id = ${design.id}`;

  await enforceRateLimit(`artwork:${user.id}`, 12, 3600);
  const provider = resolveImage(await loadAiSettings(sql, design.organization_id));
  if (!provider) throw new ApiError(503, "No image generation provider is configured (demo mode). Upload a background image instead.");

  const spec = design.design_spec as unknown as DesignSpec;
  let prompt = buildArtworkPrompt(spec, spec.brief);
  if (body.direction) prompt += ` Additional direction from the editor (decorative only, still no text or people): ${body.direction.replace(/[<>]/g, "")}.`;

  const started = new Date();
  const base = { project_id: design.project_id, organization_id: design.organization_id, requested_by: user.id, progress: 100, concept_count: 1, mode: "ai", image_provider: `${provider.id}:${provider.model}`, started_at: started };
  try {
    const result = await withRetry(() => provider.generate(prompt, aspectFor(width, height)), { attempts: 3 });
    const stored = await storeFile(design.organization_id, "artwork", result.bytes, result.mimeType);
    await sql`insert into uploaded_assets (organization_id, project_id, uploaded_by, kind, storage_path, public_url, mime_type, size_bytes)
      values (${design.organization_id}, ${design.project_id}, ${user.id}, 'artwork', ${stored.path}, ${stored.publicUrl}, ${result.mimeType}, ${result.bytes.byteLength})`;
    const cost = estimateCost({ images: 1 });
    await sql`insert into poster_generations ${sql({ ...base, status: "succeeded", stage: "Background regenerated", usage: { images: 1 }, cost_usd: cost, completed_at: new Date() })}`;
    await logActivity({ organizationId: design.organization_id, actorId: user.id, action: "design.artwork_regenerated", entityType: "poster_design", entityId: design.id, metadata: { provider: provider.id, cost } });
    return ok({ url: stored.publicUrl });
  } catch (err) {
    await sql`insert into poster_generations ${sql({ ...base, status: "failed", stage: "Background regeneration failed", error: (err as Error).message.slice(0, 500), completed_at: new Date() })}`;
    throw new ApiError(502, `The image provider failed: ${(err as Error).message}`);
  }
});
