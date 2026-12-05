import { after } from "next/server";
import { ApiError, dbError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { logActivity } from "@/lib/api/activity";
import { isOrgMember } from "@/lib/auth/permissions";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { generateSchema } from "@/lib/validation/schemas";
import { resolveImage, resolveLlm } from "@/modules/ai/providers";
import { disabledThemeKeys, loadAiSettings, monthToDateCost } from "@/modules/ai/settings";
import { runGeneration } from "@/modules/poster-engine/generate";
import type { PosterAssetsInput } from "@/types/poster";

export const maxDuration = 300;

/** Start an asynchronous poster generation job. Poll GET /api/generations/:id for progress. */
export const POST = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, generateSchema);

  if (!hasServiceRole()) throw new ApiError(503, "Generation needs SUPABASE_SERVICE_ROLE_KEY on the server. See the setup guide.");
  if (!isOrgMember(user, body.organizationId)) throw new ApiError(403, "You are not a member of this organization.");

  const admin = createAdminClient();
  const settings = await loadAiSettings(admin, body.organizationId);
  await enforceRateLimit(`generate:${user.id}`, settings.generations_per_hour, 3600);

  if (body.conceptCount > settings.max_concepts) throw new ApiError(400, `Your organization allows up to ${settings.max_concepts} concepts per generation.`);
  if (settings.monthly_budget_usd !== null) {
    const spent = await monthToDateCost(admin, body.organizationId);
    if (spent >= settings.monthly_budget_usd) throw new ApiError(402, "The organization's monthly AI budget has been reached. Ask an administrator to raise it.");
  }

  // hierarchy integrity: school ∈ org, department ∈ school
  if (body.schoolId) {
    const { data } = await supabase.from("schools").select("id").eq("id", body.schoolId).eq("organization_id", body.organizationId).maybeSingle();
    if (!data) throw new ApiError(400, "The selected school does not belong to this organization.");
  }
  if (body.departmentId) {
    if (!body.schoolId) throw new ApiError(400, "Select a school before choosing a department.");
    const { data } = await supabase.from("departments").select("id").eq("id", body.departmentId).eq("school_id", body.schoolId).maybeSingle();
    if (!data) throw new ApiError(400, "The selected department does not belong to this school.");
  }

  // resolve uploaded assets (must belong to the same organization)
  const allIds = [...body.assets.personPhotos, ...body.assets.achievementPhotos, ...body.assets.eventPhotos, ...body.assets.supportingPhotos, ...body.assets.logos];
  const urlById = new Map<string, string>();
  if (allIds.length) {
    const { data, error } = await supabase.from("uploaded_assets").select("id, public_url").in("id", allIds).eq("organization_id", body.organizationId);
    dbError(error);
    (data ?? []).forEach((a) => urlById.set(a.id, a.public_url));
    if (urlById.size !== new Set(allIds).size) throw new ApiError(400, "One or more uploaded images could not be found for this organization.");
  }
  const urls = (ids: string[]) => ids.map((id) => urlById.get(id)!).filter(Boolean);
  const assets: PosterAssetsInput = {
    personPhotos: urls(body.assets.personPhotos),
    achievementPhotos: urls(body.assets.achievementPhotos),
    eventPhotos: urls(body.assets.eventPhotos),
    supportingPhotos: urls(body.assets.supportingPhotos),
    extraLogos: urls(body.assets.logos),
  };

  // project (create or reuse for regeneration)
  let projectId = body.projectId;
  if (projectId) {
    const { data: existing, error } = await supabase.from("poster_projects").select("id, organization_id").eq("id", projectId).maybeSingle();
    dbError(error);
    if (!existing) throw new ApiError(404, "Poster project not found.");
    if (existing.organization_id !== body.organizationId) throw new ApiError(400, "A project cannot move between organizations.");
    const { error: upErr } = await supabase
      .from("poster_projects")
      .update({ title: body.content.posterTitle, school_id: body.schoolId ?? null, department_id: body.departmentId ?? null, style_preference: body.style, format: body.format, concept_count: body.conceptCount })
      .eq("id", projectId);
    dbError(upErr, "Could not update the poster project.");
  } else {
    const { data: created, error } = await supabase
      .from("poster_projects")
      .insert({
        organization_id: body.organizationId, school_id: body.schoolId ?? null, department_id: body.departmentId ?? null, created_by: user.id,
        title: body.content.posterTitle, status: "draft", style_preference: body.style, format: body.format, concept_count: body.conceptCount,
      })
      .select("id")
      .single();
    dbError(error, "Could not create the poster project.");
    projectId = created!.id as string;
  }

  const c = body.content;
  const { error: contentErr } = await supabase.from("poster_content").upsert(
    {
      project_id: projectId, poster_title: c.posterTitle, person_name: c.personName, designation: c.designation ?? null, achievement_title: c.achievementTitle,
      achievement_description: c.achievementDescription ?? null, award_name: c.awardName ?? null, event_name: c.eventName ?? null,
      achievement_date: c.achievementDate ?? null, organization_name: c.organizationName, school_name: c.schoolName ?? null,
      department_name: c.departmentName ?? null, additional_info: c.additionalInfo ?? null,
    },
    { onConflict: "project_id" },
  );
  dbError(contentErr, "Could not save the poster content.");

  // attach uploads to the project
  if (allIds.length) await supabase.from("uploaded_assets").update({ project_id: projectId }).in("id", allIds);

  const llm = resolveLlm(settings);
  const image = resolveImage(settings);
  const mode = llm || image ? "ai" : "demo";
  const { data: generation, error: genErr } = await supabase
    .from("poster_generations")
    .insert({
      project_id: projectId, organization_id: body.organizationId, requested_by: user.id, status: "queued", progress: 0, stage: "Queued",
      concept_count: body.conceptCount, mode, llm_provider: llm ? `${llm.id}:${llm.model}` : null, image_provider: image ? `${image.id}:${image.model}` : null,
    })
    .select("id")
    .single();
  dbError(genErr, "Could not start the generation job.");
  const generationId = generation!.id as string;

  const disabledThemes = await disabledThemeKeys(admin, body.organizationId);
  let pinned: { themeKey: string; layoutKey: string; typographyKey: string } | null = null;
  if (body.templateId) {
    const { data: template } = await supabase.from("design_templates").select("theme_key, layout_key, typography_key, is_active").eq("id", body.templateId).maybeSingle();
    if (!template || !template.is_active) throw new ApiError(404, "That template is not available.");
    pinned = { themeKey: template.theme_key, layoutKey: template.layout_key, typographyKey: template.typography_key ?? "modern_sans" };
  }
  after(() =>
    runGeneration(admin, {
      generationId, projectId: projectId!, organizationId: body.organizationId, schoolId: body.schoolId ?? null, departmentId: body.departmentId ?? null,
      requestedBy: user.id, content: c, style: body.style, format: body.format, conceptCount: body.conceptCount, assets, settings, disabledThemes, pinned,
    }),
  );

  await logActivity(supabase, { organizationId: body.organizationId, actorId: user.id, action: "poster.generation_started", entityType: "poster_project", entityId: projectId, metadata: { generationId, concepts: body.conceptCount, mode } });
  return ok({ projectId, generationId, mode }, { status: 202 });
});
