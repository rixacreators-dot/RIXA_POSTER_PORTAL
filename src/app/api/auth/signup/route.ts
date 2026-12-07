import { ApiError, clientIp, ok, parseBody, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { serverEnv } from "@/lib/env";
import { signupSchema } from "@/lib/validation/schemas";

/**
 * Create an account. The very first account becomes the super administrator.
 * After that, self-signup can be disabled with ALLOW_PUBLIC_SIGNUP=false
 * (people then join only through administrator invitations).
 */
export const POST = withApi(async (req) => {
  await enforceRateLimit(`signup:${clientIp(req)}`, 10, 3600);
  const body = await parseBody(req, signupSchema);
  const sql = db();
  const passwordHash = await hashPassword(body.password);

  const result = await sql.begin(async (tx) => {
    // serialize signups so exactly one first user becomes super admin
    await tx`select pg_advisory_xact_lock(727401)`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from users`;
    if (n > 0 && !serverEnv().allowPublicSignup) throw new ApiError(403, "Sign-up is by invitation only. Ask your administrator to invite you.");
    const [existing] = await tx`select id from users where lower(email) = ${body.email}`;
    if (existing) throw new ApiError(409, "An account with this email already exists. Sign in instead.");
    const [user] = await tx<{ id: string }[]>`
      insert into users (email, password_hash, full_name) values (${body.email}, ${passwordHash}, ${body.fullName}) returning id`;
    if (n === 0) await tx`insert into user_roles (user_id, role) values (${user.id}, 'super_admin')`;
    return { userId: user.id, first: n === 0 };
  });

  await createSession(sql, result.userId, req.headers.get("user-agent"));
  await logActivity({ organizationId: null, actorId: result.userId, action: result.first ? "user.bootstrap_super_admin" : "user.signed_up", entityType: "user", entityId: result.userId });
  return ok({ signedIn: true, superAdmin: result.first }, { status: 201 });
});
