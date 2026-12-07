import "server-only";
import { db, type Queryable as Sql } from "@/lib/db";

export type ActivityInput = {
  organizationId: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

/** Audit log write. Never throws: auditing must not break the user's action. */
export async function logActivity(input: ActivityInput, sql: Sql = db()) {
  try {
    await sql`
      insert into activity_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
      values (${input.organizationId}, ${input.actorId}, ${input.action}, ${input.entityType}, ${input.entityId ?? null}, ${(input.metadata ?? {}) as never})`;
  } catch (err) {
    console.warn("[activity] failed to log", input.action, (err as Error).message);
  }
}
