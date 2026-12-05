import "server-only";
import { z } from "zod";
import type { PosterContent } from "@/types/poster";
import { isRetryableStatus } from "../retry";
import { ProviderError, type LlmProvider } from "../types";
import { BRIEF_SYSTEM_PROMPT, BriefSchema, briefUserMessage } from "./prompt";

/** OpenAI-compatible chat-completions brief provider (works with gateways via OPENAI_BASE_URL). */
export class OpenAIBriefProvider implements LlmProvider {
  readonly id = "openai" as const;

  constructor(private apiKey: string, readonly model: string, private baseUrl: string) {}

  async generateBrief(content: PosterContent) {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          response_format: { type: "json_schema", json_schema: { name: "design_brief", strict: true, schema: z.toJSONSchema(BriefSchema) } },
          messages: [
            { role: "system", content: BRIEF_SYSTEM_PROMPT },
            { role: "user", content: briefUserMessage(content) },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      throw new ProviderError(`Could not reach the OpenAI endpoint: ${(e as Error).message}`, this.id, true);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ProviderError(`OpenAI brief request failed (${res.status}): ${body.slice(0, 300)}`, this.id, isRetryableStatus(res.status), res.status);
    }
    const json = await res.json();
    const raw = json?.choices?.[0]?.message?.content;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ProviderError("OpenAI returned a brief that was not valid JSON.", this.id, true);
    }
    const result = BriefSchema.safeParse(parsed);
    if (!result.success) throw new ProviderError("OpenAI returned a brief that did not match the schema.", this.id, true);
    return {
      draft: result.data,
      usage: { inputTokens: json?.usage?.prompt_tokens, outputTokens: json?.usage?.completion_tokens },
    };
  }
}
