import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MembershipRow, Profile, UserRoleRow } from "@/types/database";
import { canAccessAdmin, type SessionUser } from "./permissions";

/** Resolves the signed-in user with roles and memberships, once per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: roles }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>(),
    supabase.from("user_roles").select("*").eq("user_id", user.id).returns<UserRoleRow[]>(),
    supabase.from("organization_members").select("*").eq("user_id", user.id).returns<MembershipRow[]>(),
  ]);

  if (profile && profile.is_active === false) return null;

  const roleRows = roles ?? [];
  return {
    id: user.id,
    email: user.email ?? null,
    fullName: profile?.full_name || user.email?.split("@")[0] || "User",
    designation: profile?.designation ?? null,
    avatarUrl: profile?.avatar_url ?? null,
    roles: roleRows,
    memberships: memberships ?? [],
    isSuperAdmin: roleRows.some((r) => r.role === "super_admin"),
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
