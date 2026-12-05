import "server-only";
import { isRetryableStatus } from "../retry";
import { ProviderError, type ImageAspect, type ImageProvider } from "../types";

const SIZES: Record<ImageAspect, string> = {
  portrait: "1024x1536",
  story: "1024x1536",
  square: "1024x1024",
  landscape: "1536x1024",
};

/** OpenAI Images API (gpt-image-1 returns base64 PNG). */
export class OpenAIImageProvider implements ImageProvider {
  readonly id = "openai" as const;

  constructor(private apiKey: string, readonly model: string, private baseUrl: string) {}

  async generate(prompt: string, aspect: ImageAspect) {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/images/generations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ model: this.model, prompt, size: SIZES[aspect], n: 1, quality: "medium" }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      throw new ProviderError(`Could not reach the OpenAI image endpoint: ${(e as Error).message}`, this.id, true);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ProviderError(`OpenAI image generation failed (${res.status}): ${body.slice(0, 300)}`, this.id, isRetryableStatus(res.status), res.status);
    }
    const json = await res.json();
    const item = json?.data?.[0];
    if (item?.b64_json) {
      return { bytes: Uint8Array.from(Buffer.from(item.b64_json, "base64")), mimeType: "image/png" as const, usage: { images: 1 } };
    }
    if (item?.url) {
      const img = await fetch(item.url, { signal: AbortSignal.timeout(60_000) });
      if (!img.ok) throw new ProviderError("Generated image could not be downloaded.", this.id, true, img.status);
      return { bytes: new Uint8Array(await img.arrayBuffer()), mimeType: "image/png" as const, usage: { images: 1 } };
    }
    throw new ProviderError("OpenAI returned no image data.", this.id, true);
  }
}
