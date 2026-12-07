import "server-only";
import type { Sql } from "@/lib/db";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "./providers";

type Row = AiSettings & { organization_id: string | null; monthly_budget_usd: string | number | null };

/** Organization settings override the platform default row; both override built-in defaults. */
export async function loadAiSettings(sql: Sql, organizationId: string): Promise<AiSettings & { scope: "organization" | "platform" | "default" }> {
  const rows = await sql<Row[]>`select * from ai_provider_settings where organization_id = ${organizationId} or organization_id is null`;
  const org = rows.find((r) => r.organization_id === organizationId);
  const row = org ?? rows.find((r) => r.organization_id === null);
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

export async function monthToDateCost(sql: Sql, organizationId: string) {
  const [row] = await sql<{ total: string | null }[]>`
    select coalesce(sum(cost_usd), 0) as total from poster_generations
    where organization_id = ${organizationId} and created_at >= date_trunc('month', now())`;
  return Number(row?.total ?? 0);
}

/** Theme keys disabled for the organization: disabled on the platform, or disabled by the organization. */
export async function disabledThemeKeys(sql: Sql, organizationId: string) {
  const rows = await sql<{ key: string }[]>`
    select distinct key from design_themes
    where is_active = false and (organization_id is null or organization_id = ${organizationId})`;
  return rows.map((r) => r.key);
}
