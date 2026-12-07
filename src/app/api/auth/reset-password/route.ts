import { ApiError, clientIp, ok, parseBody, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { consumeAuthToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { setPasswordSchema } from "@/lib/validation/schemas";

/** Set a password from an invitation or reset link, sign out other sessions, and sign in. */
export const POST = withApi(async (req) => {
  await enforceRateLimit(`reset:${clientIp(req)}`, 20, 3600);
  const body = await parseBody(req, setPasswordSchema);
  const sql = db();
  const passwordHash = await hashPassword(body.password);
  const userId = await sql.begin(async (tx) => {
    const token = await consumeAuthToken(tx, body.token);
    if (!token) throw new ApiError(400, "This link is invalid, has already been used, or has expired. Ask for a new one.");
    const [user] = await tx<{ id: string; is_active: boolean }[]>`update users set password_hash = ${passwordHash} where id = ${token.user_id} returning id, is_active`;
    if (!user?.is_active) throw new ApiError(403, "This account has been deactivated. Contact your administrator.");
    await tx`delete from sessions where user_id = ${user.id}`;
    return user.id;
  });
  await createSession(sql, userId, req.headers.get("user-agent"));
  await logActivity({ organizationId: null, actorId: userId, action: "user.password_set", entityType: "user", entityId: userId });
  return ok({ signedIn: true });
});
