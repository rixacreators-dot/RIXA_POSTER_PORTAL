import { ApiError, clientIp, ok, parseBody, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { DUMMY_HASH, verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loginSchema } from "@/lib/validation/schemas";

export const POST = withApi(async (req) => {
  const body = await parseBody(req, loginSchema);
  await enforceRateLimit(`login:${clientIp(req)}`, 30, 900);
  await enforceRateLimit(`login:${body.email}`, 10, 900);
  const sql = db();
  const [user] = await sql<{ id: string; password_hash: string | null; is_active: boolean }[]>`
    select id, password_hash, is_active from users where lower(email) = ${body.email}`;
  // always run the hash comparison so response time doesn't reveal whether the email exists
  const valid = await verifyPassword(body.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !valid) throw new ApiError(401, "That email and password don't match an account.");
  if (!user.is_active) throw new ApiError(403, "This account has been deactivated. Contact your administrator.");
  await createSession(sql, user.id, req.headers.get("user-agent"));
  return ok({ signedIn: true });
});
