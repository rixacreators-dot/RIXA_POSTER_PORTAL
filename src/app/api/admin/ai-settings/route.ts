import { ApiError, dbError, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { aiSettingsSchema } from "@/lib/validation/schemas";
import { DEFAULT_AI_SETTINGS, providerCredentialStatus } from "@/modules/ai/providers";

/** Provider selection for an organization (?organizationId=) or the platform default. Secrets are never returned. */
export const GET = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (organizationId ? !canManageOrganization(user, organizationId) : !user.isSuperAdmin) throw new ApiError(403, "Administrator access required.");
  let query = supabase.from("ai_provider_settings").select("*");
  query = organizationId ? query.eq("organization_id", organizationId) : query.is("organization_id", null);
  const { data, error } = await query.maybeSingle();
  dbError(error);

  const { data: usageRows } = await (organizationId
    ? supabase.from("poster_generations").select("status, mode, cost_usd, created_at, usage").eq("organization_id", organizationId)
    : supabase.from("poster_generations").select("status, mode, cost_usd, created_at, usage")
  ).gte("created_at", new Date(Date.now() - 30 * 86400_000).toISOString()).limit(10000);
  const rows = usageRows ?? [];
  const usage = {
    jobs: rows.length,
    failed: rows.filter((r) => r.status === "failed").length,
    partial: rows.filter((r) => r.status === "partial").length,
    demo: rows.filter((r) => r.mode === "demo").length,
    images: rows.reduce((s, r) => s + Number((r.usage as Record<string, number>)?.images ?? 0), 0),
    tokens: rows.reduce((s, r) => s + Number((r.usage as Record<string, number>)?.inputTokens ?? 0) + Number((r.usage as Record<string, number>)?.outputTokens ?? 0), 0),
    costUsd: rows.reduce((s, r) => s + Number(r.cost_usd ?? 0), 0),
  };
  return ok({ settings: data ?? { ...DEFAULT_AI_SETTINGS, organization_id: organizationId }, inherited: !data, credentials: providerCredentialStatus(), usage });
});

export const PUT = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const body = await parseBody(req, aiSettingsSchema);
  if (body.organization_id ? !canManageOrganization(user, body.organization_id) : !user.isSuperAdmin) throw new ApiError(403, "Administrator access required.");
  let existingQuery = supabase.from("ai_provider_settings").select("id");
  existingQuery = body.organization_id ? existingQuery.eq("organization_id", body.organization_id) : existingQuery.is("organization_id", null);
  const { data: existing } = await existingQuery.maybeSingle();
  const { data, error } = existing
    ? await supabase.from("ai_provider_settings").update(body).eq("id", existing.id).select().single()
    : await supabase.from("ai_provider_settings").insert(body).select().single();
  dbError(error, "Could not save AI settings.");
  await logActivity(supabase, { organizationId: body.organization_id, actorId: user.id, action: "ai_settings.updated", entityType: "ai_provider_settings", entityId: data!.id, metadata: { llm: body.llm_provider, image: body.image_provider, demo: body.force_demo_mode } });
  return ok(data);
});
