import { ApiError, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { aiSettingsSchema } from "@/lib/validation/schemas";
import { DEFAULT_AI_SETTINGS, providerCredentialStatus } from "@/modules/ai/providers";

/** Provider selection for an organization (?organizationId=) or the platform default. Secrets are never returned. */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (organizationId ? !canManageOrganization(user, organizationId) : !user.isSuperAdmin) throw new ApiError(403, "Administrator access required.");
  const [data] = await sql`select * from ai_provider_settings where organization_id is not distinct from ${organizationId}::uuid`;
  const orgFilter = organizationId ? sql`and organization_id = ${organizationId}` : sql``;
  const [usage] = await sql<{ jobs: number; failed: number; partial: number; demo: number; images: number; tokens: number; costUsd: number }[]>`
    select count(*)::int as jobs,
           count(*) filter (where status = 'failed')::int as failed,
           count(*) filter (where status = 'partial')::int as partial,
           count(*) filter (where mode = 'demo')::int as demo,
           coalesce(sum((usage->>'images')::numeric), 0)::float8 as images,
           coalesce(sum(coalesce((usage->>'inputTokens')::numeric, 0) + coalesce((usage->>'outputTokens')::numeric, 0)), 0)::float8 as tokens,
           coalesce(sum(cost_usd), 0)::float8 as "costUsd"
    from poster_generations where created_at >= now() - interval '30 days' ${orgFilter}`;
  return ok({ settings: data ?? { ...DEFAULT_AI_SETTINGS, organization_id: organizationId }, inherited: !data, credentials: providerCredentialStatus(), usage });
});

export const PUT = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, aiSettingsSchema);
  if (body.organization_id ? !canManageOrganization(user, body.organization_id) : !user.isSuperAdmin) throw new ApiError(403, "Administrator access required.");
  const values = { ...body, monthly_budget_usd: body.monthly_budget_usd ?? null, llm_model: body.llm_model ?? null, image_model: body.image_model ?? null };
  const data = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(727402)`;
    const [existing] = await tx<{ id: string }[]>`select id from ai_provider_settings where organization_id is not distinct from ${body.organization_id}::uuid`;
    const [row] = existing
      ? await tx`update ai_provider_settings set ${tx(values)} where id = ${existing.id} returning *`
      : await tx`insert into ai_provider_settings ${tx(values)} returning *`;
    return row;
  });
  await logActivity({ organizationId: body.organization_id, actorId: user.id, action: "ai_settings.updated", entityType: "ai_provider_settings", entityId: data.id, metadata: { llm: body.llm_provider, image: body.image_provider, demo: body.force_demo_mode } });
  return ok(data);
});
