import "server-only";
import type { Sql } from "@/lib/db";
import type { BrandingInput, DesignSpec, PosterAssetsInput, PosterContent, PosterFormat, PosterLayer, StylePreference } from "@/types/poster";
import QRCode from "qrcode";
import { aspectFor } from "@/modules/ai/artwork";
import { createDesignBrief } from "@/modules/ai/design-brief";
import { estimateCost, resolveImage, resolveLlm, type AiSettings } from "@/modules/ai/providers";
import { withRetry } from "@/modules/ai/retry";
import type { Usage } from "@/modules/ai/types";
import { storeFile } from "@/lib/storage/assets";
import { localGet } from "@/lib/storage/local";
import { cutoutPerson } from "@/lib/image/cutout";
import { logActivity } from "@/lib/api/activity";
import { TYPOGRAPHY } from "./catalog";
import { buildInstitutionalArtworkPrompt, composeInstitutional, INST_LAYOUTS, resolveInstTheme, selectInstitutionalDirections } from "./institutional";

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

async function update(sql: Sql, id: string, patch: Record<string, unknown>) {
  try {
    await sql`update poster_generations set ${sql(patch as Record<string, never>)} where id = ${id}`;
  } catch (err) {
    console.error("[generation] status update failed", (err as Error).message);
  }
}

export async function loadBranding(sql: Sql, organizationId: string, schoolId: string | null, departmentId: string | null): Promise<BrandingInput> {
  const [org] = await sql<{ logo_url: string | null; qr_url: string | null; header_url: string | null; website: string | null; contact_phone: string | null; primary_color: string; secondary_color: string; accent_color: string; logo_position: BrandingInput["logoPosition"]; branding_locked: boolean; school_logo: string | null; department_logo: string | null }[]>`
    select o.logo_url, o.qr_url, o.header_url, o.website, o.contact_phone, o.primary_color, o.secondary_color, o.accent_color, o.logo_position, o.branding_locked,
           (select logo_url from schools where id = ${schoolId}::uuid and organization_id = o.id) as school_logo,
           (select logo_url from departments where id = ${departmentId}::uuid and organization_id = o.id) as department_logo
    from organizations o where o.id = ${organizationId}`;
  if (!org) throw new Error("Organization not found");
  return {
    organizationLogoUrl: org.logo_url,
    schoolLogoUrl: org.school_logo,
    departmentLogoUrl: org.department_logo,
    primaryColor: org.primary_color,
    secondaryColor: org.secondary_color,
    accentColor: org.accent_color,
    logoPosition: org.logo_position,
    brandingLocked: org.branding_locked,
    qrUrl: org.qr_url,
    headerUrl: org.header_url,
    website: org.website,
    contactPhone: org.contact_phone,
  };
}

/**
 * The footer QR code: the organization's uploaded QR image, or a QR code generated from
 * the poster's (or organization's) website. Generated once per run and stored like any upload.
 */
async function resolveQr(sql: Sql, job: GenerationJob, branding: BrandingInput, warnings: string[]): Promise<string | null> {
  if (branding.qrUrl) return branding.qrUrl;
  const raw = (job.content.website?.trim() || branding.website?.trim() || "");
  if (!raw) return null;
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const png = await QRCode.toBuffer(url, { type: "png", errorCorrectionLevel: "M", margin: 1, width: 600, color: { dark: "#000000", light: "#ffffff" } });
    const bytes = new Uint8Array(png);
    const stored = await storeFile(job.organizationId, "qr", bytes, "image/png");
    await sql`
      insert into uploaded_assets (organization_id, project_id, uploaded_by, kind, storage_path, public_url, mime_type, size_bytes, width, height)
      values (${job.organizationId}, ${job.projectId}, ${job.requestedBy}, 'qr', ${stored.path}, ${stored.publicUrl}, 'image/png', ${bytes.byteLength}, 600, 600)`;
    return stored.publicUrl;
  } catch (err) {
    warnings.push(`The QR code could not be created (${(err as Error).message}); the footer was laid out without it.`);
    return null;
  }
}

/**
 * Cuts the person out of the first person photo (background removed, face untouched) so the
 * composer can stand them on the poster like a studio composite. Falls back to the framed photo.
 */
async function resolveCutout(sql: Sql, job: GenerationJob, warnings: string[]): Promise<{ url: string; width: number; height: number } | null> {
  const src = job.assets.personPhotos[0];
  if (!src || process.env.CUTOUT_DISABLED === "true") return null;
  try {
    let bytes: Uint8Array;
    if (src.startsWith("/api/files/")) bytes = await localGet(decodeURIComponent(src.slice("/api/files/".length)));
    else {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`photo download failed (${res.status})`);
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    const cut = await cutoutPerson(bytes);
    if (!cut) return null;
    const png = new Uint8Array(cut.png);
    const stored = await storeFile(job.organizationId, "cutout", png, "image/png");
    await sql`
      insert into uploaded_assets (organization_id, project_id, uploaded_by, kind, storage_path, public_url, mime_type, size_bytes, width, height)
      values (${job.organizationId}, ${job.projectId}, ${job.requestedBy}, 'cutout', ${stored.path}, ${stored.publicUrl}, 'image/png', ${png.byteLength}, ${cut.width}, ${cut.height})`;
    return { url: stored.publicUrl, width: cut.width, height: cut.height };
  } catch (err) {
    warnings.push(`The person photo could not be cut out (${(err as Error).message}); it was placed in a frame instead.`);
    return null;
  }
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
 * with the server's own database connection; the request that authorized it has finished.
 */
export async function runGeneration(sql: Sql, job: GenerationJob) {
  const usage: Required<Usage> = { inputTokens: 0, outputTokens: 0, images: 0 };
  const warnings: string[] = [];
  const llm = resolveLlm(job.settings);
  const imageProvider = resolveImage(job.settings);

  try {
    await update(sql, job.generationId, { status: "running", progress: 5, stage: "Understanding the achievement", started_at: new Date().toISOString(), attempts: 1 });

    // 1–4. content understanding, category, tone, creative brief
    const { brief, usage: briefUsage, warnings: briefWarnings } = await createDesignBrief(job.content, llm, job.generationId);
    usage.inputTokens += briefUsage.inputTokens ?? 0;
    usage.outputTokens += briefUsage.outputTokens ?? 0;
    warnings.push(...briefWarnings);
    await update(sql, job.generationId, { progress: 18, stage: `Design brief ready · ${brief.category.replace(/_/g, " ")}`, category: brief.category });

    // 5. unique directions, avoiding the organization's recent history
    const recent = await sql<{ signature: string }[]>`
      select signature from poster_designs where organization_id = ${job.organizationId} order by created_at desc limit 40`;
    // Every poster uses the institutional house format; concepts differ in colour theme, layout variant and typography.
    const directions = selectInstitutionalDirections({
      style: job.style,
      count: job.conceptCount,
      recentSignatures: recent.map((r) => r.signature),
      seed: job.generationId,
    });
    await update(sql, job.generationId, { progress: 26, stage: `Selected ${directions.length} distinct creative directions` });

    // Wizard-uploaded logos are placed alongside (never instead of) the official logo.
    const branding = await loadBranding(sql, job.organizationId, job.schoolId, job.departmentId);
    const qrUrl = await resolveQr(sql, job, branding, warnings);
    const cutout = await resolveCutout(sql, job, warnings);

    // 6. artwork per concept
    let completed = 0;
    let aiFailures = 0;
    const artwork = await mapLimit(directions, IMAGE_CONCURRENCY, async (direction, i) => {
      const prompt = buildInstitutionalArtworkPrompt(direction, brief, job.content);
      if (!imageProvider) return { url: null as string | null, source: llm ? ("procedural" as const) : ("demo" as const), prompt };
      try {
        const result = await withRetry(() => imageProvider.generate(prompt, aspectFor(job.format.width, job.format.height)), { attempts: 3 });
        if (imageProvider.id !== "cloudflare") usage.images += 1; // Cloudflare's daily allowance is free: don't bill it
        const stored = await storeFile(job.organizationId, "artwork", result.bytes, result.mimeType);
        await sql`
          insert into uploaded_assets (organization_id, project_id, uploaded_by, kind, storage_path, public_url, mime_type, size_bytes)
          values (${job.organizationId}, ${job.projectId}, ${job.requestedBy}, 'artwork', ${stored.path}, ${stored.publicUrl}, ${result.mimeType}, ${result.bytes.byteLength})`;
        return { url: stored.publicUrl, source: "ai" as const, prompt };
      } catch (err) {
        aiFailures += 1;
        warnings.push(`Concept ${i + 1}: AI artwork failed (${(err as Error).message}). A procedural background was used instead.`);
        return { url: null, source: "procedural_fallback" as const, prompt };
      } finally {
        completed += 1;
        await update(sql, job.generationId, { progress: 26 + Math.round((completed / directions.length) * 54), stage: `Artwork ${completed} of ${directions.length}` });
      }
    });

    // 7–9. compose layers, validate hierarchy, persist
    await update(sql, job.generationId, { progress: 84, stage: "Placing text, logos and photographs" });
    for (let i = 0; i < directions.length; i++) {
      const direction = directions[i];
      const composed = composeInstitutional({
        width: job.format.width,
        height: job.format.height,
        direction,
        brief,
        content: job.content,
        branding,
        assets: job.assets,
        artworkUrl: artwork[i].url,
        qrUrl,
        cutout,
      });
      composed.warnings.forEach((w) => warnings.push(`Concept ${i + 1}: ${w}`));
      const spec: DesignSpec = {
        ...direction,
        themeName: resolveInstTheme(direction.themeKey, branding).name,
        layoutName: INST_LAYOUTS[direction.layoutKey]?.name ?? direction.layoutKey,
        typographyName: TYPOGRAPHY[direction.typographyKey].name,
        brief,
        palette: composed.palette,
        artworkPrompt: artwork[i].prompt,
      };
      await sql.begin(async (tx) => {
        const [design] = await tx<{ id: string }[]>`
          insert into poster_designs (project_id, generation_id, organization_id, concept_index, name, design_spec, signature, width, height, background_url, artwork_source, created_by)
          values (${job.projectId}, ${job.generationId}, ${job.organizationId}, ${i}, ${`${spec.themeName} · ${spec.layoutName}`}, ${spec as never}::jsonb,
                  ${direction.signature}, ${job.format.width}, ${job.format.height}, ${artwork[i].url}, ${artwork[i].source}, ${job.requestedBy})
          returning id`;
        const rows = composed.layers.map((layer: PosterLayer, order) => ({
          design_id: design.id,
          organization_id: job.organizationId,
          layer_order: order,
          type: layer.type,
          name: layer.name,
          role: layer.role ?? null,
          props: layer.props as never,
          locked: layer.locked ?? false,
        }));
        if (rows.length) await tx`insert into poster_layers ${tx(rows)}`;
      });
    }

    const partial = aiFailures > 0 || warnings.some((w) => w.startsWith("LLM brief failed"));
    const cost = estimateCost(usage);
    await update(sql, job.generationId, {
      status: partial ? "partial" : "succeeded",
      progress: 100,
      stage: partial ? "Completed with warnings" : "Completed",
      warnings,
      usage,
      cost_usd: Number(cost.toFixed(4)),
      completed_at: new Date().toISOString(),
      error: aiFailures === directions.length && imageProvider ? "The image provider failed for every concept." : null,
    });
    await sql`
      update poster_projects set category = ${brief.category},
        status = case when status in ('draft', 'generated', 'rejected') then 'generated'::poster_status else status end
      where id = ${job.projectId}`;
    await logActivity({ organizationId: job.organizationId, actorId: job.requestedBy, action: "poster.generated", entityType: "poster_project", entityId: job.projectId, metadata: { generationId: job.generationId, concepts: directions.length, mode: llm || imageProvider ? "ai" : "demo", partial, cost } }, sql);
  } catch (err) {
    console.error("[generation] failed", err);
    await update(sql, job.generationId, {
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
