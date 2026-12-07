import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, type Sql } from "@/lib/db";
import { isDatabaseConfigured } from "@/lib/env";
import type { MembershipRow, UserRoleRow } from "@/types/database";
import { canAccessAdmin, type SessionUser } from "./permissions";
import { hashToken, newToken } from "./tokens";

export const SESSION_COOKIE = "cc_session";
const SESSION_DAYS = 30;

/** Create a session row and set the httpOnly cookie (call from route handlers only). */
export async function createSession(sql: Sql, userId: string, userAgent: string | null) {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await sql`insert into sessions (user_id, token_hash, user_agent, expires_at) values (${userId}, ${hashToken(token)}, ${userAgent?.slice(0, 300) ?? null}, ${expires})`;
  await sql`update users set last_login_at = now() where id = ${userId}`;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db()`delete from sessions where token_hash = ${hashToken(token)}`;
  jar.delete(SESSION_COOKIE);
}

/** Resolves the signed-in user with roles and memberships, once per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Read the cookie first: it marks this as request-time work, so the
  // environment check below never runs (and gets baked in) during prerendering.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isDatabaseConfigured()) return null;
  if (!token || token.length > 100) return null;
  const sql = db();
  const [u] = await sql<{ id: string; email: string; full_name: string | null; designation: string | null; avatar_url: string | null }[]>`
    select u.id, u.email, u.full_name, u.designation, u.avatar_url
    from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${hashToken(token)} and s.expires_at > now() and u.is_active`;
  if (!u) return null;
  const [roles, memberships] = await Promise.all([
    sql<UserRoleRow[]>`select id, user_id, role, organization_id, school_id, department_id from user_roles where user_id = ${u.id}`,
    sql<MembershipRow[]>`select id, organization_id, user_id, school_id, department_id from organization_members where user_id = ${u.id}`,
  ]);
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name || u.email.split("@")[0] || "User",
    designation: u.designation,
    avatarUrl: u.avatar_url,
    roles: [...roles],
    memberships: [...memberships],
    isSuperAdmin: roles.some((r) => r.role === "super_admin"),
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!canAccessAdmin(user)) redirect("/dashboard?denied=admin");
  return user;
}
