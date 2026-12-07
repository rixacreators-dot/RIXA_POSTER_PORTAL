import { isLocalStorageEnabled } from "@/lib/env";
import { localGet } from "@/lib/storage/local";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf" };

/** Serves files from the local store (.uploads). Disabled when R2 is configured, and in production unless LOCAL_STORAGE=true. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[...key]">) {
  if (!isLocalStorageEnabled()) return new Response("Not found", { status: 404 });
  const { key } = await ctx.params;
  const joined = key.join("/");
  const ext = joined.split(".").pop() ?? "";
  try {
    const bytes = await localGet(joined);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
