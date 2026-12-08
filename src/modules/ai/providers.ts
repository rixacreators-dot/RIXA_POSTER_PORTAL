import "server-only";
import { serverEnv } from "@/lib/env";
import { OpenAIImageProvider } from "./image/openai";
import { StabilityImageProvider } from "./image/stability";
import { CloudflareImageProvider } from "./image/cloudflare";
import { AnthropicBriefProvider } from "./llm/anthropic";
import { OpenAIBriefProvider } from "./llm/openai";
import type { ImageProvider, LlmProvider } from "./types";

export type AiSettings = {
  llm_provider: "auto" | "anthropic" | "openai" | "none";
  llm_model: string | null;
  image_provider: "auto" | "openai" | "stability" | "cloudflare" | "none";
  image_model: string | null;
  force_demo_mode: boolean;
  max_concepts: number;
  monthly_budget_usd: number | null;
  generations_per_hour: number;
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  llm_provider: "auto",
  llm_model: null,
  image_provider: "auto",
  image_model: null,
  force_demo_mode: false,
  max_concepts: 8,
  monthly_budget_usd: null,
  generations_per_hour: 30,
};

export function resolveLlm(settings: AiSettings): LlmProvider | null {
  if (settings.force_demo_mode) return null;
  const env = serverEnv();
  const choice = settings.llm_provider === "auto" ? env.llmProvider : settings.llm_provider;
  if (choice === "anthropic" && env.anthropicApiKey) return new AnthropicBriefProvider(env.anthropicApiKey, settings.llm_model || env.anthropicModel);
  if (choice === "openai" && env.openaiApiKey) return new OpenAIBriefProvider(env.openaiApiKey, settings.llm_model || env.openaiLlmModel, env.openaiBaseUrl);
  return null;
}

export function resolveImage(settings: AiSettings): ImageProvider | null {
  if (settings.force_demo_mode) return null;
  const env = serverEnv();
  const choice = settings.image_provider === "auto" ? env.imageProvider : settings.image_provider;
  if (choice === "openai" && env.openaiApiKey) return new OpenAIImageProvider(env.openaiApiKey, settings.image_model || env.openaiImageModel, env.openaiBaseUrl);
  if (choice === "stability" && env.stabilityApiKey) return new StabilityImageProvider(env.stabilityApiKey, settings.image_model || env.stabilityEngine);
  if (choice === "cloudflare" && env.cloudflareAccountId && env.cloudflareAiToken) return new CloudflareImageProvider(env.cloudflareAccountId, env.cloudflareAiToken, settings.image_model || env.cloudflareImageModel);
  return null;
}

/** Credential presence only — never returns secret values. */
export function providerCredentialStatus() {
  const env = serverEnv();
  return {
    anthropic: Boolean(env.anthropicApiKey),
    openai: Boolean(env.openaiApiKey),
    stability: Boolean(env.stabilityApiKey),
    cloudflare: Boolean(env.cloudflareAccountId && env.cloudflareAiToken),
    defaultLlm: env.llmProvider,
    defaultImage: env.imageProvider,
    defaultModels: { anthropic: env.anthropicModel, openai: env.openaiLlmModel, openaiImage: env.openaiImageModel, stability: env.stabilityEngine, cloudflare: env.cloudflareImageModel },
  };
}

export function estimateCost(usage: { inputTokens?: number; outputTokens?: number; images?: number }) {
  const env = serverEnv();
  return ((usage.inputTokens ?? 0) / 1000) * env.costPer1kIn + ((usage.outputTokens ?? 0) / 1000) * env.costPer1kOut + (usage.images ?? 0) * env.costPerImage;
}
