import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ActivityInput = {
  organizationId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

/** Audit log write. Never throws: auditing must not break the user's action. */
export async function logActivity(supabase: SupabaseClient, input: ActivityInput) {
  const { error } = await supabase.from("activity_logs").insert({
    organization_id: input.organizationId,
    actor_id: input.actorId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    metadata: input.metadata ?? {},
  });
  if (error) console.warn("[activity] failed to log", input.action, error.message);
}
