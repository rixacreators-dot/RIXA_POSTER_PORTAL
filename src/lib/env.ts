/**
 * Environment access. Public values may be read anywhere; everything else is
 * server-only and must never be imported into client components.
 */

export const publicEnv = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
};

export function isDatabaseConfigured() {
  const url = process.env.DATABASE_URL ?? "";
  return /^postgres(ql)?:\/\//.test(url) && !url.includes("USER:PASSWORD@HOST");
}

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function serverEnv() {
  return {
    databaseUrl: process.env.DATABASE_URL ?? "",
    databaseSsl: (process.env.DATABASE_SSL ?? "").toLowerCase(), // "require" | "disable" | ""
    databasePoolMax: num(process.env.DATABASE_POOL_MAX, 10),
    allowPublicSignup: (process.env.ALLOW_PUBLIC_SIGNUP ?? "true").toLowerCase() !== "false",
    // Cloudflare R2 (S3-compatible object storage)
    r2AccountId: process.env.R2_ACCOUNT_ID ?? "",
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    r2Bucket: process.env.R2_BUCKET ?? "",
    r2PublicUrl: (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, ""),
    // Optional transactional email (invites, password resets) via Resend
    resendApiKey: process.env.RESEND_API_KEY ?? "",
    emailFrom: process.env.EMAIL_FROM ?? "",
    // AI providers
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
    cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
    cloudflareAiToken: process.env.CLOUDFLARE_AI_TOKEN ?? "",
    cloudflareImageModel: process.env.CLOUDFLARE_IMAGE_MODEL || "@cf/black-forest-labs/flux-1-schnell",
    costPerImage: num(process.env.COST_PER_IMAGE_USD, 0.04),
    costPer1kIn: num(process.env.COST_PER_1K_LLM_INPUT_TOKENS_USD, 0.004),
    costPer1kOut: num(process.env.COST_PER_1K_LLM_OUTPUT_TOKENS_USD, 0.02),
    maxUploadBytes: num(process.env.MAX_UPLOAD_MB, 10) * 1024 * 1024,
    generationRateLimit: num(process.env.GENERATION_RATE_LIMIT_PER_HOUR, 30),
  };
}

export function isR2Configured() {
  const e = serverEnv();
  return Boolean(e.r2AccountId && e.r2AccessKeyId && e.r2SecretAccessKey && e.r2Bucket && e.r2PublicUrl);
}

/**
 * Local disk storage (./.uploads, served by /api/files): always used in development
 * when R2 isn't configured; in production only when LOCAL_STORAGE=true (single-server
 * installs and local testing of a production build).
 */
export function isLocalStorageEnabled() {
  if (isR2Configured()) return false;
  return process.env.NODE_ENV !== "production" || (process.env.LOCAL_STORAGE ?? "").toLowerCase() === "true";
}

export function isEmailConfigured() {
  const e = serverEnv();
  return Boolean(e.resendApiKey && e.emailFrom);
}
