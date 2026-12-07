import "server-only";
import { AwsClient } from "aws4fetch";
import { serverEnv } from "@/lib/env";

let client: AwsClient | null = null;
function r2() {
  const e = serverEnv();
  if (!client) client = new AwsClient({ accessKeyId: e.r2AccessKeyId, secretAccessKey: e.r2SecretAccessKey, service: "s3", region: "auto" });
  return client;
}

/** S3 API endpoint for an object: https://<account>.r2.cloudflarestorage.com/<bucket>/<key> */
function objectUrl(key: string) {
  const e = serverEnv();
  const safeKey = key.split("/").map(encodeURIComponent).join("/");
  return `https://${e.r2AccountId}.r2.cloudflarestorage.com/${encodeURIComponent(e.r2Bucket)}/${safeKey}`;
}

/** Public URL through the bucket's public domain (r2.dev subdomain or a custom domain). */
export function r2PublicUrl(key: string) {
  return `${serverEnv().r2PublicUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

export async function r2Put(key: string, bytes: Uint8Array, contentType: string) {
  const res = await r2().fetch(objectUrl(key), {
    method: "PUT",
    body: bytes as unknown as BodyInit,
    headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=31536000, immutable", "Content-Length": String(bytes.byteLength) },
  });
  if (!res.ok) throw new Error(`R2 upload failed (${res.status}): ${(await res.text().catch(() => "")).slice(0, 200)}`);
}

export async function r2Delete(key: string) {
  const res = await r2().fetch(objectUrl(key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed (${res.status})`);
}
