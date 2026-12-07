import { after } from "next/server";
import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { logActivity } from "@/lib/api/activity";
import { canEditProject, canViewProject, isOrgMember } from "@/lib/auth/permissions";
import { loadProjectAccess } from "@/lib/db/helpers";
import { generateSchema } from "@/lib/validation/schemas";
import { resolveImage, resolveLlm } from "@/modules/ai/providers";
import { disabledThemeKeys, loadAiSettings, monthToDateCost } from "@/modules/ai/settings";
import { runGeneration } from "@/modules/poster-engine/generate";
import type { PosterAssetsInput } from "@/types/poster";

export const maxDuration = 300;

/** Start an asynchronous poster generation job. Poll GET /api/generations/:id for progress. */
export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, generateSchema);
  if (!isOrgMember(user, body.organizationId)) throw new ApiError(403, "You are not a member of this organization.");

  const settings = await loadAiSettings(sql, body.organizationId);
  await enforceRateLimit(`generate:${user.id}`, settings.generations_per_hour, 3600);
  if (body.conceptCount > settings.max_concepts) throw new ApiError(400, `Your organization allows up to ${settings.max_concepts} concepts per generation.`);
  if (settings.monthly_budget_usd !== null) {
    const spent = await monthToDateCost(sql, body.organizationId);
    if (spent >= settings.monthly_budget_usd) throw new ApiError(402, "The organization's monthly AI budget has been reached. Ask an administrator to raise it.");
  }

  // hierarchy integrity: school ∈ org, department ∈ school
  if (body.schoolId) {
    const [s] = await sql`select 1 from schools where id = ${body.schoolId} and organization_id = ${body.organizationId}`;
    if (!s) throw new ApiError(400, "The selected school does not belong to this organization.");
  }
  if (body.departmentId) {
    if (!body.schoolId) throw new ApiError(400, "Select a school before choosing a department.");
    const [d] = await sql`select 1 from departments where id = ${body.departmentId} and school_id = ${body.schoolId}`;
    if (!d) throw new ApiError(400, "The selected department does not belong to this school.");
  }

  // uploaded assets must belong to the same organization
  const allIds = [...new Set([...body.assets.personPhotos, ...body.assets.achievementPhotos, ...body.assets.eventPhotos, ...body.assets.supportingPhotos, ...body.assets.logos])];
  const urlById = new Map<string, string>();
  if (allIds.length) {
    const rows = await sql<{ id: string; public_url: string }[]>`select id, public_url from uploaded_assets where id = any(${allIds}::uuid[]) and organization_id = ${body.organizationId}`;
    rows.forEach((a) => urlById.set(a.id, a.public_url));
    if (urlById.size !== allIds.length) throw new ApiError(400, "One or more uploaded images could not be found for this organization.");
  }
  const urls = (ids: string[]) => ids.map((id) => urlById.get(id)!).filter(Boolean);
  const assets: PosterAssetsInput = {
    personPhotos: urls(body.assets.personPhotos),
    achievementPhotos: urls(body.assets.achievementPhotos),
    eventPhotos: urls(body.assets.eventPhotos),
    supportingPhotos: urls(body.assets.supportingPhotos),
    extraLogos: urls(body.assets.logos),
  };

  let pinned: { themeKey: string; layoutKey: string; typographyKey: string } | null = null;
  if (body.templateId) {
    const [t] = await sql<{ theme_key: string; layout_key: string; typography_key: string | null }[]>`
      select theme_key, layout_key, typography_key from design_templates
      where id = ${body.templateId} and is_active and (organization_id is null or organization_id = ${body.organizationId})`;
    if (!t) throw new ApiError(404, "That template is not available.");
    pinned = { themeKey: t.theme_key, layoutKey: t.layout_key, typographyKey: t.typography_key ?? "modern_sans" };
  }

  if (body.projectId) {
    const existing = await loadProjectAccess(sql, body.projectId);
    if (!canViewProject(user, existing)) throw new ApiError(404, "Poster project not found.");
    if (!canEditProject(user, existing)) throw new ApiError(403, "You cannot regenerate this poster.");
    if (existing.organization_id !== body.organizationId) throw new ApiError(400, "A project cannot move between organizations.");
    if (["submitted", "under_review"].includes(existing.status)) throw new ApiError(409, "This poster is in review. Wait for the decision before regenerating.");
  }

  const llm = resolveLlm(settings);
  const image = resolveImage(settings);
  const mode = llm || image ? "ai" : "demo";
  const c = body.content;

  const { projectId, generationId } = await sql.begin(async (tx) => {
    let projectId = body.projectId;
    if (projectId) {
      await tx`
        update poster_projects set title = ${c.posterTitle}, school_id = ${body.schoolId ?? null}, department_id = ${body.departmentId ?? null},
          style_preference = ${body.style}, format = ${body.format as never}::jsonb, concept_count = ${body.conceptCount}
        where id = ${projectId}`;
    } else {
      const [created] = await tx<{ id: string }[]>`
        insert into poster_projects (organization_id, school_id, department_id, created_by, title, status, style_preference, format, concept_count)
        values (${body.organizationId}, ${body.schoolId ?? null}, ${body.departmentId ?? null}, ${user.id}, ${c.posterTitle}, 'draft', ${body.style},
                ${body.format as never}::jsonb, ${body.conceptCount})
        returning id`;
      projectId = created.id;
    }
    const content = {
      project_id: projectId, poster_title: c.posterTitle, person_name: c.personName || null, designation: c.designation ?? null, achievement_title: c.achievementTitle || null,
      achievement_description: c.achievementDescription ?? null, award_name: c.awardName ?? null, event_name: c.eventName ?? null,
      achievement_date: c.achievementDate ?? null, organization_name: c.organizationName, school_name: c.schoolName ?? null,
      department_name: c.departmentName ?? null, additional_info: c.additionalInfo ?? null,
      poster_type: c.posterType, person_role: c.personRole ?? null, register_number: c.registerNumber ?? null, programme_title: c.programmeTitle ?? null, programme_subtitle: c.programmeSubtitle ?? null,
      highlights: c.highlights, tagline: c.tagline ?? null, academic_year: c.academicYear ?? null,
      contact_phone: c.contactPhone ?? null, website: c.website ?? null,
    };
    const { project_id: _pid, ...contentUpdate } = content;
    void _pid;
    await tx`insert into poster_content ${tx(content)} on conflict (project_id) do update set ${tx(contentUpdate)}`;
    if (allIds.length) await tx`update uploaded_assets set project_id = ${projectId} where id = any(${allIds}::uuid[]) and organization_id = ${body.organizationId}`;
    const [generation] = await tx<{ id: string }[]>`
      insert into poster_generations (project_id, organization_id, requested_by, status, progress, stage, concept_count, mode, llm_provider, image_provider)
      values (${projectId}, ${body.organizationId}, ${user.id}, 'queued', 0, 'Queued', ${body.conceptCount}, ${mode},
              ${llm ? `${llm.id}:${llm.model}` : null}, ${image ? `${image.id}:${image.model}` : null})
      returning id`;
    return { projectId: projectId!, generationId: generation.id };
  });

  const disabledThemes = await disabledThemeKeys(sql, body.organizationId);
  after(() =>
    runGeneration(sql, {
      generationId, projectId, organizationId: body.organizationId, schoolId: body.schoolId ?? null, departmentId: body.departmentId ?? null,
      requestedBy: user.id, content: c, style: body.style, format: body.format, conceptCount: body.conceptCount, assets, settings, disabledThemes, pinned,
    }),
  );

  await logActivity({ organizationId: body.organizationId, actorId: user.id, action: "poster.generation_started", entityType: "poster_project", entityId: projectId, metadata: { generationId, concepts: body.conceptCount, mode, title: c.posterTitle } });
  return ok({ projectId, generationId, mode }, { status: 202 });
});
