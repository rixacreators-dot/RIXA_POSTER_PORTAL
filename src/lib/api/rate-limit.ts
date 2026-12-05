import "server-only";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { ApiError } from "./http";

const memory = new Map<string, { start: number; count: number }>();

/**
 * Fixed-window rate limit. Uses the database (atomic, shared across serverless
 * instances) when the service role is configured, otherwise a per-instance map.
 */
export async function enforceRateLimit(key: string, limit: number, windowSeconds: number) {
  if (hasServiceRole()) {
    const { data, error } = await createAdminClient().rpc("check_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: windowSeconds });
    if (!error) {
      if (data === false) throw new ApiError(429, "Too many requests. Please wait a little and try again.");
      return;
    }
    console.warn("[rate-limit] falling back to memory limiter:", error.message);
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
