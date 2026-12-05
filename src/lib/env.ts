/**
 * Environment access. Public values may be read anywhere; everything else is
 * server-only and must never be imported into client components.
 */

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
};

export function isSupabaseConfigured() {
  return Boolean(
    publicEnv.supabaseUrl &&
      publicEnv.supabaseAnonKey &&
      !publicEnv.supabaseUrl.includes("your-project-ref") &&
      !publicEnv.supabaseAnonKey.startsWith("your-"),
  );
}

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function serverEnv() {
  return {
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || "poster-assets",
    llmProvider: (process.env.LLM_PROVIDER ?? "anthropic").toLowerCase(),
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
    anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
    openaiApiKey: process.env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
    openaiLlmModel: process.env.OPENAI_LLM_MODEL || "gpt-4.1-mini",
    imageProvider: (process.env.IMAGE_PROVIDER ?? "openai").toLowerCase(),
    openaiImageModel: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
    stabilityApiKey: process.env.STABILITY_API_KEY ?? "",
    stabilityEngine: process.env.STABILITY_ENGINE || "stable-image/generate/core",
    costPerImage: num(process.env.COST_PER_IMAGE_USD, 0.04),
    costPer1kIn: num(process.env.COST_PER_1K_LLM_INPUT_TOKENS_USD, 0.004),
    costPer1kOut: num(process.env.COST_PER_1K_LLM_OUTPUT_TOKENS_USD, 0.02),
    maxUploadBytes: num(process.env.MAX_UPLOAD_MB, 10) * 1024 * 1024,
    generationRateLimit: num(process.env.GENERATION_RATE_LIMIT_PER_HOUR, 30),
  };
}
