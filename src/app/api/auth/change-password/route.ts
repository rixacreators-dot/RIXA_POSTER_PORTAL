import { cookies } from "next/headers";
import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { hashToken } from "@/lib/auth/tokens";
import { changePasswordSchema } from "@/lib/validation/schemas";

/** Change your own password. Other sessions are signed out; this one stays. */
export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  await enforceRateLimit(`change-password:${user.id}`, 10, 3600);
  const body = await parseBody(req, changePasswordSchema);
  const [row] = await sql<{ password_hash: string | null }[]>`select password_hash from users where id = ${user.id}`;
  if (!(await verifyPassword(body.currentPassword, row?.password_hash ?? null))) throw new ApiError(400, "Your current password is incorrect.");
  const passwordHash = await hashPassword(body.newPassword);
  const current = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  await sql.begin(async (tx) => {
    await tx`update users set password_hash = ${passwordHash} where id = ${user.id}`;
    await tx`delete from sessions where user_id = ${user.id} and token_hash <> ${hashToken(current)}`;
  });
  await logActivity({ organizationId: null, actorId: user.id, action: "user.password_changed", entityType: "user", entityId: user.id });
  return ok({ changed: true });
});
