import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "./providers";

/** Organization settings override the platform default row; both override built-in defaults. */
export async function loadAiSettings(admin: SupabaseClient, organizationId: string): Promise<AiSettings & { scope: "organization" | "platform" | "default" }> {
  const { data } = await admin
    .from("ai_provider_settings")
    .select("*")
    .or(`organization_id.eq.${organizationId},organization_id.is.null`);
  const org = data?.find((r) => r.organization_id === organizationId);
  const platform = data?.find((r) => r.organization_id === null);
  const row = org ?? platform;
  if (!row) return { ...DEFAULT_AI_SETTINGS, scope: "default" };
  return {
    llm_provider: row.llm_provider,
    llm_model: row.llm_model,
    image_provider: row.image_provider,
    image_model: row.image_model,
    force_demo_mode: row.force_demo_mode,
    max_concepts: row.max_concepts,
    monthly_budget_usd: row.monthly_budget_usd === null ? null : Number(row.monthly_budget_usd),
    generations_per_hour: row.generations_per_hour,
    scope: org ? "organization" : "platform",
  };
}

export async function monthToDateCost(admin: SupabaseClient, organizationId: string) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { data } = await admin.from("poster_generations").select("cost_usd").eq("organization_id", organizationId).gte("created_at", start.toISOString());
  return (data ?? []).reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);
}

export async function disabledThemeKeys(admin: SupabaseClient, organizationId: string) {
  const { data } = await admin
    .from("design_themes")
    .select("key, organization_id, is_active")
    .or(`organization_id.eq.${organizationId},organization_id.is.null`);
  const rows = data ?? [];
  // an organization-level row overrides the global row for the same key
  const byKey = new Map<string, boolean>();
  rows.filter((r) => r.organization_id === null).forEach((r) => byKey.set(r.key, r.is_active));
  rows.filter((r) => r.organization_id !== null).forEach((r) => byKey.set(r.key, r.is_active));
  return [...byKey.entries()].filter(([, active]) => !active).map(([key]) => key);
}
