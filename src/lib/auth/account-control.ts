import "server-only";
import { ApiError } from "@/lib/api/http";
import { canManageOrganization, type SessionUser } from "@/lib/auth/permissions";
import type { Sql } from "@/lib/db";

/**
 * Account-wide actions (deactivation, reset links) affect every organization the
 * person belongs to, so an organization admin may only take them when they manage
 * all of that person's organizations; super administrators are protected.
 */
export async function assertAccountControl(sql: Sql, user: SessionUser, targetId: string, organizationId: string) {
  if (user.isSuperAdmin) return;
  const [member] = await sql`select 1 from organization_members where organization_id = ${organizationId} and user_id = ${targetId}`;
  if (!member) throw new ApiError(404, "This user is not a member of the organization.");
  const [{ superAdmin }] = await sql<{ superAdmin: boolean }[]>`select exists (select 1 from user_roles where user_id = ${targetId} and role = 'super_admin') as "superAdmin"`;
  if (superAdmin) throw new ApiError(403, "Only a super administrator can manage this account.");
  const orgs = await sql<{ organization_id: string }[]>`select organization_id from organization_members where user_id = ${targetId}`;
  if (orgs.some((o) => !canManageOrganization(user, o.organization_id))) throw new ApiError(403, "This person also belongs to an organization you don't manage. Ask a super administrator.");
}
