import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Queryable } from "@/lib/db";

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type TokenPurpose = "invite" | "reset";
const TTL_HOURS: Record<TokenPurpose, number> = { invite: 24 * 7, reset: 2 };

/** Issue a one-time token; earlier unused tokens of the same purpose are revoked. */
export async function issueAuthToken(sql: Queryable, userId: string, purpose: TokenPurpose) {
  const token = newToken();
  await sql`update auth_tokens set used_at = now() where user_id = ${userId} and purpose = ${purpose} and used_at is null`;
  await sql`
    insert into auth_tokens (user_id, purpose, token_hash, expires_at)
    values (${userId}, ${purpose}, ${hashToken(token)}, now() + make_interval(hours => ${TTL_HOURS[purpose]}))`;
  return token;
}

/** Atomically consume a valid token. Returns the user id, or null if invalid, used or expired. */
export async function consumeAuthToken(sql: Queryable, token: string) {
  const [row] = await sql<{ user_id: string; purpose: TokenPurpose }[]>`
    update auth_tokens set used_at = now()
    where token_hash = ${hashToken(token)} and used_at is null and expires_at > now()
    returning user_id, purpose`;
  return row ?? null;
}

/** Look up a token without consuming it (to show who it is for). */
export async function peekAuthToken(sql: Queryable, token: string) {
  const [row] = await sql<{ purpose: TokenPurpose; email: string; full_name: string | null }[]>`
    select t.purpose, u.email, u.full_name from auth_tokens t join users u on u.id = t.user_id
    where t.token_hash = ${hashToken(token)} and t.used_at is null and t.expires_at > now()`;
  return row ?? null;
}
