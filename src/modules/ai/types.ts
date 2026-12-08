import type { PosterContent } from "@/types/poster";

export type Usage = { inputTokens?: number; outputTokens?: number; images?: number };

export type BriefDraft = {
  category: string;
  tone: string;
  kicker: string;
  appreciationLine: string;
  motifs: string[];
  colorMood: string;
};

export interface LlmProvider {
  readonly id: "anthropic" | "openai";
  readonly model: string;
  generateBrief(content: PosterContent): Promise<{ draft: BriefDraft; usage: Usage }>;
}

export type ImageAspect = "portrait" | "square" | "landscape" | "story";

export interface ImageProvider {
  readonly id: "openai" | "stability" | "cloudflare";
  readonly model: string;
  generate(prompt: string, aspect: ImageAspect): Promise<{ bytes: Uint8Array; mimeType: "image/png" | "image/jpeg" | "image/webp"; usage: Usage }>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly provider: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
