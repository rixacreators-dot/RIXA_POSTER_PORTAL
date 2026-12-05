import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BrandingInput, DesignSpec, PosterAssetsInput, PosterContent, PosterFormat, PosterLayer, StylePreference } from "@/types/poster";
import { aspectFor, buildArtworkPrompt } from "@/modules/ai/artwork";
import { createDesignBrief } from "@/modules/ai/design-brief";
import { estimateCost, resolveImage, resolveLlm, type AiSettings } from "@/modules/ai/providers";
import { withRetry } from "@/modules/ai/retry";
import type { Usage } from "@/modules/ai/types";
import { storeFile } from "@/lib/storage/assets";
import { LAYOUTS, THEME_MAP, TYPOGRAPHY } from "./catalog";
import { composePoster } from "./composer";
import { selectDirections } from "./variation-engine";

export type GenerationJob = {
  generationId: string;
  projectId: string;
  organizationId: string;
  schoolId: string | null;
  departmentId: string | null;
  requestedBy: string;
  content: PosterContent;
  style: StylePreference;
  format: PosterFormat;
  conceptCount: number;
  assets: PosterAssetsInput;
  settings: AiSettings;
  disabledThemes: string[];
  pinned?: { themeKey: string; layoutKey: string; typographyKey: string } | null;
};

const IMAGE_CONCURRENCY = 3;

async function update(admin: SupabaseClient, id: string, patch: Record<string, unknown>) {
  const { error } = await admin.from("poster_generations").update(patch).eq("id", id);
  if (error) console.error("[generation] status update failed", error.message);
}

export async function loadBranding(admin: SupabaseClient, organizationId: string, schoolId: string | null, departmentId: string | null): Promise<BrandingInput> {
  const [{ data: org }, school, dept] = await Promise.all([
    admin.from("organizations").select("logo_url, primary_color, secondary_color, accent_color, logo_position, branding_locked").eq("id", organizationId).single(),
    schoolId ? admin.from("schools").select("logo_url").eq("id", schoolId).maybeSingle() : Promise.resolve({ data: null }),
    departmentId ? admin.from("departments").select("logo_url").eq("id", departmentId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!org) throw new Error("Organization not found");
  return {
    organizationLogoUrl: org.logo_url,
    schoolLogoUrl: (school.data as { logo_url: string | null } | null)?.logo_url ?? null,
    departmentLogoUrl: (dept.data as { logo_url: string | null } | null)?.logo_url ?? null,
    primaryColor: org.primary_color,
    secondaryColor: org.secondary_color,
    accentColor: org.accent_color,
    logoPosition: org.logo_position,
    brandingLocked: org.branding_locked,
  };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    }),
  );
  return results;
}

/**
 * The autonomous design pipeline. Runs after the HTTP response (via `after()`),
 * using the service role because the request that authorized it has finished.
 */
export async function runGeneration(admin: SupabaseClient, job: GenerationJob) {
  const usage: Required<Usage> = { inputTokens: 0, outputTokens: 0, images: 0 };
  const warnings: string[] = [];
  const llm = resolveLlm(job.settings);
  const imageProvider = resolveImage(job.settings);

  try {
    await update(admin, job.generationId, { status: "running", progress: 5, stage: "Understanding the achievement", started_at: new Date().toISOString(), attempts: 1 });

    // 1–4. content understanding, category, tone, creative brief
    const { brief, usage: briefUsage, warnings: briefWarnings } = await createDesignBrief(job.content, llm, job.generationId);
    usage.inputTokens += briefUsage.inputTokens ?? 0;
    usage.outputTokens += briefUsage.outputTokens ?? 0;
    warnings.push(...briefWarnings);
    await update(admin, job.generationId, { progress: 18, stage: `Design brief ready · ${brief.category.replace(/_/g, " ")}`, category: brief.category });

    // 5. unique directions, avoiding the organization's recent history
    const { data: recent } = await admin
      .from("poster_designs")
      .select("signature")
      .eq("organization_id", job.organizationId)
      .order("created_at", { ascending: false })
      .limit(40);
    const directions = selectDirections({
      category: brief.category,
      style: job.style,
      count: job.conceptCount,
      recentSignatures: (recent ?? []).map((r) => r.signature as string),
      hasPersonPhoto: job.assets.personPhotos.length + job.assets.achievementPhotos.length + job.assets.eventPhotos.length > 0,
      seed: job.generationId,
      disabledThemes: job.disabledThemes,
      pinned: job.pinned,
    });
    await update(admin, job.generationId, { progress: 26, stage: `Selected ${directions.length} distinct creative directions` });

    // Wizard-uploaded logos are placed alongside (never instead of) the official logo.
    const branding = await loadBranding(admin, job.organizationId, job.schoolId, job.departmentId);

    // 6. artwork per concept
    let completed = 0;
    let aiFailures = 0;
    const artwork = await mapLimit(directions, IMAGE_CONCURRENCY, async (direction, i) => {
      const prompt = buildArtworkPrompt(direction, brief);
      if (!imageProvider) return { url: null as string | null, source: llm ? ("procedural" as const) : ("demo" as const), prompt };
      try {
        const result = await withRetry(() => imageProvider.generate(prompt, aspectFor(job.format.width, job.format.height)), { attempts: 3 });
        usage.images += 1;
        const stored = await storeFile(job.organizationId, "artwork", result.bytes, result.mimeType);
        await admin.from("uploaded_assets").insert({
          organization_id: job.organizationId, project_id: job.projectId, uploaded_by: job.requestedBy, kind: "artwork",
          storage_path: stored.path, public_url: stored.publicUrl, mime_type: result.mimeType, size_bytes: result.bytes.byteLength,
        });
        return { url: stored.publicUrl, source: "ai" as const, prompt };
      } catch (err) {
        aiFailures += 1;
        warnings.push(`Concept ${i + 1}: AI artwork failed (${(err as Error).message}). A procedural background was used instead.`);
        return { url: null, source: "procedural_fallback" as const, prompt };
      } finally {
        completed += 1;
        await update(admin, job.generationId, { progress: 26 + Math.round((completed / directions.length) * 54), stage: `Artwork ${completed} of ${directions.length}` });
      }
    });

    // 7–9. compose layers, validate hierarchy, persist
    await update(admin, job.generationId, { progress: 84, stage: "Placing text, logos and photographs" });
    for (let i = 0; i < directions.length; i++) {
      const direction = directions[i];
      const composed = composePoster({
        width: job.format.width,
        height: job.format.height,
        direction,
        brief,
        content: job.content,
        branding,
        assets: job.assets,
        artworkUrl: artwork[i].url,
      });
      composed.warnings.forEach((w) => warnings.push(`Concept ${i + 1}: ${w}`));
      const spec: DesignSpec = {
        ...direction,
        themeName: THEME_MAP[direction.themeKey].name,
        layoutName: LAYOUTS[direction.layoutKey].name,
        typographyName: TYPOGRAPHY[direction.typographyKey].name,
        brief,
        palette: composed.palette,
        artworkPrompt: artwork[i].prompt,
      };
      const { data: design, error } = await admin
        .from("poster_designs")
        .insert({
          project_id: job.projectId,
          generation_id: job.generationId,
          organization_id: job.organizationId,
          concept_index: i,
          name: `${spec.themeName} · ${spec.layoutName}`,
          design_spec: spec,
          signature: direction.signature,
          width: job.format.width,
          height: job.format.height,
          background_url: artwork[i].url,
          artwork_source: artwork[i].source,
          created_by: job.requestedBy,
        })
        .select("id")
        .single();
      if (error || !design) throw new Error(`Saving concept ${i + 1} failed: ${error?.message}`);
      const rows = composed.layers.map((layer: PosterLayer, order) => ({
        design_id: design.id,
        organization_id: job.organizationId,
        layer_order: order,
        type: layer.type,
        name: layer.name,
        role: layer.role ?? null,
        props: layer.props,
        locked: layer.locked ?? false,
      }));
      const { error: layerError } = await admin.from("poster_layers").insert(rows);
      if (layerError) throw new Error(`Saving layers for concept ${i + 1} failed: ${layerError.message}`);
    }

    const partial = aiFailures > 0 || warnings.some((w) => w.startsWith("LLM brief failed"));
    const cost = estimateCost(usage);
    await update(admin, job.generationId, {
      status: partial ? "partial" : "succeeded",
      progress: 100,
      stage: partial ? "Completed with warnings" : "Completed",
      warnings,
      usage,
      cost_usd: Number(cost.toFixed(4)),
      completed_at: new Date().toISOString(),
      error: aiFailures === directions.length && imageProvider ? "The image provider failed for every concept." : null,
    });
    await admin.from("poster_projects").update({ status: "generated", category: brief.category }).eq("id", job.projectId);
    await admin.from("activity_logs").insert({
      organization_id: job.organizationId, actor_id: job.requestedBy, action: "poster.generated", entity_type: "poster_project", entity_id: job.projectId,
      metadata: { generationId: job.generationId, concepts: directions.length, mode: llm || imageProvider ? "ai" : "demo", partial, cost },
    });
  } catch (err) {
    console.error("[generation] failed", err);
    await update(admin, job.generationId, {
      status: "failed",
      stage: "Failed",
      error: (err as Error).message.slice(0, 1000),
      warnings,
      usage,
      cost_usd: Number(estimateCost(usage).toFixed(4)),
      completed_at: new Date().toISOString(),
    });
  }
}
