import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { PosterContent } from "@/types/poster";
import { ProviderError, type LlmProvider } from "../types";
import { BRIEF_SYSTEM_PROMPT, BriefSchema, briefUserMessage } from "./prompt";

/** Claude design-brief provider (official Anthropic SDK, structured outputs). */
export class AnthropicBriefProvider implements LlmProvider {
  readonly id = "anthropic" as const;
  private client: Anthropic;

  constructor(apiKey: string, readonly model: string) {
    // The SDK retries transient errors itself (2 retries by default).
    this.client = new Anthropic({ apiKey, timeout: 90_000 });
  }

  async generateBrief(content: PosterContent) {
    try {
      const response = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "low", format: betaZodOutputFormat(BriefSchema) },
        system: BRIEF_SYSTEM_PROMPT,
        messages: [{ role: "user", content: briefUserMessage(content) }],
      });

      if (response.stop_reason === "refusal") {
        throw new ProviderError("Claude declined to write a brief for this content.", this.id, false);
      }
      if (response.stop_reason === "max_tokens") {
        throw new ProviderError("Claude's brief was cut off before completion.", this.id, true);
      }
      const parsed = response.parsed_output;
      if (!parsed) throw new ProviderError("Claude returned a brief that did not match the schema.", this.id, true);

      return {
        draft: parsed,
        usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
      };
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (error instanceof Anthropic.AuthenticationError) throw new ProviderError("Anthropic API key was rejected.", this.id, false, 401);
      if (error instanceof Anthropic.PermissionDeniedError) throw new ProviderError("Anthropic API key lacks permission for this model.", this.id, false, 403);
      if (error instanceof Anthropic.NotFoundError) throw new ProviderError(`Claude model "${this.model}" was not found.`, this.id, false, 404);
      if (error instanceof Anthropic.BadRequestError) throw new ProviderError(`Anthropic rejected the request: ${error.message}`, this.id, false, 400);
      if (error instanceof Anthropic.RateLimitError) throw new ProviderError("Anthropic rate limit reached.", this.id, true, 429);
      if (error instanceof Anthropic.APIError) throw new ProviderError(`Anthropic API error: ${error.message}`, this.id, true, error.status);
      throw new ProviderError(`Could not reach Anthropic: ${(error as Error).message}`, this.id, true);
    }
  }
}
