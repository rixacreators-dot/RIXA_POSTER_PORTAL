import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let cached: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses RLS — only use after the caller's authorization
 * has been checked, or for background jobs that act on an already-authorized request.
 */
export function createAdminClient(): SupabaseClient {
  const key = serverEnv().serviceRoleKey;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  if (!cached) {
    cached = createClient(publicEnv.supabaseUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}

export function hasServiceRole() {
  return Boolean(serverEnv().serviceRoleKey);
}
