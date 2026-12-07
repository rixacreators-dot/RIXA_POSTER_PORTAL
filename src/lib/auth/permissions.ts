import type { AppRole, MembershipRow, UserRoleRow } from "@/types/database";

/** Authorization model shared by server routes and UI (SQL predicates in the migration mirror these rules for list queries). */
export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string;
  designation: string | null;
  avatarUrl: string | null;
  roles: UserRoleRow[];
  memberships: MembershipRow[];
  isSuperAdmin: boolean;
};

export function hasRole(user: SessionUser, role: AppRole | AppRole[], organizationId?: string | null) {
  if (user.isSuperAdmin) return true;
  const roles = Array.isArray(role) ? role : [role];
  return user.roles.some((r) => roles.includes(r.role) && (!organizationId || r.organization_id === organizationId));
}

export function isOrgMember(user: SessionUser, organizationId: string) {
  return user.isSuperAdmin || user.memberships.some((m) => m.organization_id === organizationId);
}

export function memberOrgIds(user: SessionUser) {
  return [...new Set(user.memberships.map((m) => m.organization_id))];
}

export function adminOrgIds(user: SessionUser) {
  return [...new Set(user.roles.filter((r) => r.role === "university_admin" && r.organization_id).map((r) => r.organization_id as string))];
}

export const canManageOrganization = (user: SessionUser, orgId: string) => hasRole(user, "university_admin", orgId);
export const canManageTemplates = (user: SessionUser, orgId?: string) => hasRole(user, ["university_admin", "designer"], orgId);
export const canAccessAdmin = (user: SessionUser) => user.isSuperAdmin || user.roles.some((r) => r.role === "university_admin" || r.role === "designer");
export const canCreateOrganizations = (user: SessionUser) => user.isSuperAdmin;

export type ProjectScope = { organization_id: string; school_id: string | null; department_id: string | null; created_by: string };

export function canReviewProject(user: SessionUser, project: ProjectScope) {
  if (user.isSuperAdmin) return true;
  return user.roles.some(
    (r) =>
      r.organization_id === project.organization_id &&
      (r.role === "university_admin" ||
        (r.role === "dean" && !!project.school_id && r.school_id === project.school_id) ||
        (r.role === "hod" && !!project.department_id && r.department_id === project.department_id)),
  );
}

export function isReviewer(user: SessionUser) {
  return user.isSuperAdmin || user.roles.some((r) => ["university_admin", "dean", "hod"].includes(r.role));
}

export function primaryRole(user: SessionUser): AppRole {
  if (user.isSuperAdmin) return "super_admin";
  const order: AppRole[] = ["university_admin", "dean", "hod", "designer", "faculty"];
  return order.find((r) => user.roles.some((x) => x.role === r)) ?? "faculty";
}

export type ProjectAccess = ProjectScope & { status: string };

/** Mirrors SQL public.can_view_project(pid, uid). */
export function canViewProject(user: SessionUser, p: ProjectAccess) {
  return (
    p.created_by === user.id ||
    canReviewProject(user, p) ||
    hasRole(user, "designer", p.organization_id) ||
    (["approved", "published"].includes(p.status) && isOrgMember(user, p.organization_id))
  );
}

/** Mirrors SQL public.can_edit_project(pid, uid). */
export function canEditProject(user: SessionUser, p: ProjectAccess) {
  return p.created_by === user.id || canReviewProject(user, p) || (["approved", "published"].includes(p.status) && hasRole(user, "designer", p.organization_id));
}
