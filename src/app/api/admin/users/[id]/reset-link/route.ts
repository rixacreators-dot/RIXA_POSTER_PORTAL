import { z } from "zod";
import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { canManageOrganization } from "@/lib/auth/permissions";
import { issueAuthToken } from "@/lib/auth/tokens";
import { appLink, sendEmail } from "@/lib/email";
import { assertAccountControl } from "@/lib/auth/account-control";

const schema = z.object({ organizationId: z.string().uuid() });

/**
 * Issue a one-time link: an invite for accounts that never set a password, otherwise
 * a password reset. When email is configured the link is only emailed to the person;
 * otherwise it is returned for the administrator to pass on.
 */
export const POST = withApi(async (req, ctx: RouteContext<"/api/admin/users/[id]/reset-link">) => {
  const id = assertUuid((await ctx.params).id, "User");
  const { user, sql } = await requireApiUser();
  await enforceRateLimit(`reset-link:${user.id}`, 30, 3600);
  const { organizationId } = await parseBody(req, schema);
  if (!canManageOrganization(user, organizationId)) throw new ApiError(403, "Administrator access required for this organization.");
  if (id === user.id) throw new ApiError(400, "Change your own password from Settings.");
  await assertAccountControl(sql, user, id, organizationId);
  const [target] = await sql<{ email: string; full_name: string | null; password_hash: string | null; is_active: boolean }[]>`
    select email, full_name, password_hash, is_active from users where id = ${id}`;
  if (!target) throw new ApiError(404, "User not found.");
  if (!target.is_active) throw new ApiError(400, "Reactivate this account first.");

  const purpose = target.password_hash === null ? "invite" : "reset";
  const token = await issueAuthToken(sql, id, purpose);
  const url = appLink(`/reset-password?token=${token}`);
  const emailed =
    purpose === "invite"
      ? await sendEmail(target.email, "You're invited to RIXA AI STUDIO", `Welcome${target.full_name ? `, ${target.full_name}` : ""}`, "Choose a password to activate your account. The link expires in 7 days.", { label: "Activate my account", url })
      : await sendEmail(target.email, "Reset your RIXA AI STUDIO password", "Reset your password", `An administrator issued a password reset for your account. The link works once and expires in 2 hours.`, { label: "Choose a new password", url });
  await logActivity({ organizationId, actorId: user.id, action: purpose === "invite" ? "user.invite_reissued" : "user.reset_issued", entityType: "user", entityId: id });
  return ok({ purpose, emailed, link: emailed ? null : url });
});
