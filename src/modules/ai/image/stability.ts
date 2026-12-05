import "server-only";
import { isRetryableStatus } from "../retry";
import { ProviderError, type ImageAspect, type ImageProvider } from "../types";

const RATIOS: Record<ImageAspect, string> = { portrait: "4:5", story: "9:16", square: "1:1", landscape: "3:2" };

/** Stability AI Stable Image REST API (v2beta). */
export class StabilityImageProvider implements ImageProvider {
  readonly id = "stability" as const;

  constructor(private apiKey: string, readonly model: string) {}

  async generate(prompt: string, aspect: ImageAspect) {
    const form = new FormData();
    form.append("prompt", prompt);
    form.append("negative_prompt", "text, letters, words, watermark, logo, signature, people, faces, hands");
    form.append("aspect_ratio", RATIOS[aspect]);
    form.append("output_format", "png");
    let res: Response;
    try {
      res = await fetch(`https://api.stability.ai/v2beta/${this.model}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "image/*" },
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      throw new ProviderError(`Could not reach Stability AI: ${(e as Error).message}`, this.id, true);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ProviderError(`Stability image generation failed (${res.status}): ${body.slice(0, 300)}`, this.id, isRetryableStatus(res.status), res.status);
    }
    return { bytes: new Uint8Array(await res.arrayBuffer()), mimeType: "image/png" as const, usage: { images: 1 } };
  }
}
