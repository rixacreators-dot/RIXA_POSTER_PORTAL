import { ApiError, isUuid, ok, parseBody, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { adminOrgIds, canManageOrganization } from "@/lib/auth/permissions";
import { issueAuthToken } from "@/lib/auth/tokens";
import { appLink, sendEmail } from "@/lib/email";
import { inviteSchema } from "@/lib/validation/schemas";

/** Members of an organization with their roles (?organizationId=). Super admins may omit it to list every account. */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (organizationId && (!isUuid(organizationId) || !canManageOrganization(user, organizationId))) throw new ApiError(403, "Administrator access required for this organization.");
  if (!organizationId && !user.isSuperAdmin && adminOrgIds(user).length === 0) throw new ApiError(403, "Administrator access required.");
  const orgIds = organizationId ? [organizationId] : user.isSuperAdmin ? null : adminOrgIds(user);

  const people = orgIds
    ? await sql`
        select u.id, u.email, u.full_name, u.designation, u.is_active, u.created_at, u.last_login_at, (u.password_hash is null) as pending
        from users u where exists (select 1 from organization_members m where m.user_id = u.id and m.organization_id = any(${orgIds}::uuid[]))
        order by u.full_name nulls last, u.email limit 2000`
    : await sql`
        select u.id, u.email, u.full_name, u.designation, u.is_active, u.created_at, u.last_login_at, (u.password_hash is null) as pending
        from users u order by u.full_name nulls last, u.email limit 2000`;
  if (people.length === 0) return ok([]);
  const ids = people.map((p) => p.id as string);
  const [members, roles] = await Promise.all([
    sql`select id, organization_id, user_id, school_id, department_id, created_at from organization_members
        where user_id = any(${ids}::uuid[]) ${orgIds ? sql`and organization_id = any(${orgIds}::uuid[])` : sql``}`,
    sql`select * from user_roles where user_id = any(${ids}::uuid[]) ${orgIds ? sql`and (organization_id is null or organization_id = any(${orgIds}::uuid[]))` : sql``}`,
  ]);
  return ok(people.map((p) => ({ ...p, memberships: members.filter((m) => m.user_id === p.id), roles: roles.filter((r) => r.user_id === p.id) })));
});

/**
 * Add a person to an organization with a role. New emails get an account with no
 * password and a one-time invite link (emailed when email is configured, otherwise
 * returned so the administrator can share it).
 */
export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  await enforceRateLimit(`invite:${user.id}`, 60, 3600);
  const body = await parseBody(req, inviteSchema);
  if (!canManageOrganization(user, body.organizationId)) throw new ApiError(403, "Only university administrators can add members.");
  if (body.role === "dean" && !body.schoolId) throw new ApiError(400, "A dean must be assigned to a school.");
  if (body.role === "hod" && !body.departmentId) throw new ApiError(400, "An HOD must be assigned to a department.");

  const result = await sql.begin(async (tx) => {
    if (body.schoolId) {
      const [s] = await tx`select 1 from schools where id = ${body.schoolId} and organization_id = ${body.organizationId}`;
      if (!s) throw new ApiError(400, "School does not belong to this organization.");
    }
    if (body.departmentId) {
      const [d] = await tx`select 1 from departments where id = ${body.departmentId} and organization_id = ${body.organizationId}`;
      if (!d) throw new ApiError(400, "Department does not belong to this organization.");
    }
    let [target] = await tx<{ id: string; password_hash: string | null }[]>`select id, password_hash from users where lower(email) = ${body.email}`;
    const created = !target;
    if (!target) {
      [target] = await tx<{ id: string; password_hash: string | null }[]>`
        insert into users (email, full_name, default_organization_id) values (${body.email}, ${body.fullName}, ${body.organizationId}) returning id, password_hash`;
    }
    await tx`
      insert into organization_members (organization_id, user_id, school_id, department_id)
      values (${body.organizationId}, ${target.id}, ${body.schoolId ?? null}, ${body.departmentId ?? null})
      on conflict (organization_id, user_id) do update set school_id = excluded.school_id, department_id = excluded.department_id`;
    const [dup] = await tx`
      select 1 from user_roles where user_id = ${target.id} and role = ${body.role} and organization_id = ${body.organizationId}
        and school_id is not distinct from ${body.role === "dean" ? body.schoolId ?? null : null}::uuid
        and department_id is not distinct from ${body.role === "hod" ? body.departmentId ?? null : null}::uuid`;
    if (!dup) {
      await tx`
        insert into user_roles (user_id, role, organization_id, school_id, department_id)
        values (${target.id}, ${body.role}, ${body.organizationId}, ${body.role === "dean" ? body.schoolId ?? null : null}, ${body.role === "hod" ? body.departmentId ?? null : null})`;
    }
    const token = target.password_hash === null ? await issueAuthToken(tx, target.id, "invite") : null;
    return { userId: target.id, created, token };
  });

  let inviteLink: string | null = null;
  let emailed = false;
  if (result.token) {
    const url = appLink(`/reset-password?token=${result.token}`);
    emailed = await sendEmail(body.email, "You're invited to RIXA AI STUDIO", `Welcome, ${body.fullName}`, `${user.fullName} added you to RIXA AI STUDIO. Choose a password to activate your account. The link expires in 7 days.`, { label: "Activate my account", url });
    if (!emailed) inviteLink = url;
  }
  await logActivity({ organizationId: body.organizationId, actorId: user.id, action: result.token ? "user.invited" : "user.added", entityType: "user", entityId: result.userId, metadata: { email: body.email, role: body.role } });
  return ok({ userId: result.userId, invited: !!result.token, emailed, inviteLink }, { status: 201 });
});
