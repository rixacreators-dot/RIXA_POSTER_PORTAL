import "server-only";
import { db } from "@/lib/db";
import { ApiError } from "./http";

const memory = new Map<string, { start: number; count: number }>();

/**
 * Fixed-window rate limit, atomic in the database (shared by every server
 * instance). Falls back to a per-instance map only if the database call fails.
 */
export async function enforceRateLimit(key: string, limit: number, windowSeconds: number) {
  try {
    const [row] = await db()<{ ok: boolean }[]>`select public.check_rate_limit(${key}, ${limit}, ${windowSeconds}) as ok`;
    if (!row.ok) throw new ApiError(429, "Too many requests. Please wait a little and try again.");
    return;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.warn("[rate-limit] falling back to memory limiter:", (err as Error).message);
  }
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || now - entry.start > windowSeconds * 1000) {
    memory.set(key, { start: now, count: 1 });
    return;
  }
  entry.count += 1;
  if (entry.count > limit) throw new ApiError(429, "Too many requests. Please wait a little and try again.");
}
