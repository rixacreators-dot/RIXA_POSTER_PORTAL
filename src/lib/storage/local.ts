import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Development-only file store used when R2 is not configured. */
export const LOCAL_ROOT = path.join(process.cwd(), ".uploads");

export function localPath(key: string) {
  const resolved = path.resolve(LOCAL_ROOT, key);
  if (!resolved.startsWith(LOCAL_ROOT + path.sep)) throw new Error("Invalid storage key.");
  return resolved;
}

export async function localPut(key: string, bytes: Uint8Array) {
  const p = localPath(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, bytes);
}

export async function localGet(key: string) {
  return readFile(localPath(key));
}

export async function localDelete(key: string) {
  await rm(localPath(key), { force: true });
}
