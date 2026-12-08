import "server-only";
import { isRetryableStatus } from "../retry";
import { ProviderError, type ImageProvider } from "../types";

/**
 * Cloudflare Workers AI text-to-image (default FLUX.1 [schnell]).
 * Free allocation: 10,000 Neurons a day (roughly 50 poster backgrounds), then requests fail until 00:00 UTC.
 * Called only from the server; the account id and API token never reach the browser.
 */
export class CloudflareImageProvider implements ImageProvider {
  readonly id = "cloudflare" as const;

  constructor(private accountId: string, private apiToken: string, readonly model: string) {}

  // FLUX schnell on Workers AI returns a square 1024px image for every aspect; the composer crops it to the poster with "cover".
  async generate(prompt: string) {
    let res: Response;
    try {
      res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.accountId)}/ai/run/${this.model}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiToken}` },
        body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6 }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      throw new ProviderError(`Could not reach Cloudflare Workers AI: ${(e as Error).message}`, this.id, true);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const daily = res.status === 429 ? " The free daily allowance is used up; it resets at 05:30 IST." : "";
      throw new ProviderError(`Cloudflare image generation failed (${res.status}).${daily} ${body.slice(0, 300)}`, this.id, res.status !== 429 && isRetryableStatus(res.status), res.status);
    }
    const type = res.headers.get("content-type") ?? "";
    if (type.startsWith("image/")) {
      return { bytes: new Uint8Array(await res.arrayBuffer()), mimeType: (type.includes("png") ? "image/png" : "image/jpeg") as "image/png" | "image/jpeg", usage: { images: 1 } };
    }
    const json = await res.json().catch(() => null);
    const b64: string | undefined = json?.result?.image;
    if (!b64) throw new ProviderError("Cloudflare returned no image data.", this.id, true);
    const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
    // FLUX on Workers AI returns JPEG; sniff in case a model returns PNG
    const png = bytes[0] === 0x89 && bytes[1] === 0x50;
    return { bytes, mimeType: (png ? "image/png" : "image/jpeg") as "image/png" | "image/jpeg", usage: { images: 1 } };
  }
}
