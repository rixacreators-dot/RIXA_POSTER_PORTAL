import "server-only";
import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api/http";
import { isLocalStorageEnabled, isR2Configured } from "@/lib/env";
import { localDelete, localPut } from "./local";
import { r2Delete, r2PublicUrl, r2Put } from "./r2";

export type AllowedMime = "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml" | "application/pdf";

const EXT: Record<AllowedMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
};

/** Detect the real file type from magic bytes — never trust the client's MIME claim. */
export function sniffMime(bytes: Uint8Array): AllowedMime | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "%PDF") return "application/pdf";
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  return null;
}

/** Reject SVGs that can execute script when opened directly. */
export function isSafeSvg(bytes: Uint8Array) {
  const s = new TextDecoder().decode(bytes).toLowerCase();
  return !/<script|javascript:|\son[a-z]+\s*=|<foreignobject|<iframe|<embed|<object|xlink:href\s*=\s*["']\s*(?!#|data:image)/.test(s);
}

/** Pixel dimensions for PNG / JPEG / WebP (best effort). */
export function imageSize(bytes: Uint8Array, mime: AllowedMime): { width: number; height: number } | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (mime === "image/png") return { width: dv.getUint32(16), height: dv.getUint32(20) };
    if (mime === "image/jpeg") {
      let i = 2;
      while (i < bytes.length) {
        if (bytes[i] !== 0xff) return null;
        const marker = bytes[i + 1];
        const len = dv.getUint16(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: dv.getUint16(i + 5), width: dv.getUint16(i + 7) };
        }
        i += 2 + len;
      }
    }
    if (mime === "image/webp") {
      const chunk = String.fromCharCode(...bytes.slice(12, 16));
      if (chunk === "VP8 ") return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
      if (chunk === "VP8L") {
        const b = dv.getUint32(21, true);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (chunk === "VP8X") {
        const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        return { width: w, height: h };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Objects are stored in Cloudflare R2 (S3-compatible) under organization-scoped keys:
 *   <organizationId>/<folder>/<yyyy-mm>/<uuid>.<ext>
 * Without R2, files go to ./.uploads and are served by /api/files/<key>: always in
 * development, and in production only with LOCAL_STORAGE=true.
 */
export async function storeFile(organizationId: string, folder: string, bytes: Uint8Array, mime: AllowedMime) {
  const key = `${organizationId}/${folder}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${EXT[mime]}`;
  if (isR2Configured()) {
    await r2Put(key, bytes, mime);
    return { path: key, publicUrl: r2PublicUrl(key) };
  }
  if (!isLocalStorageEnabled()) {
    throw new ApiError(503, "Image storage isn't set up yet. An administrator needs to add the Cloudflare R2 settings (R2_*) to the server, or set LOCAL_STORAGE=true for a single-server install.");
  }
  await localPut(key, bytes);
  return { path: key, publicUrl: `/api/files/${key}` };
}

export async function removeFiles(paths: string[]) {
  if (paths.length === 0) return;
  await Promise.all(
    paths.map(async (key) => {
      try {
        if (isR2Configured()) await r2Delete(key);
        else await localDelete(key);
      } catch (err) {
        console.warn("[storage] remove failed", key, (err as Error).message);
      }
    }),
  );
}
