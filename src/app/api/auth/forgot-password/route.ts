import { clientIp, ok, parseBody, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { issueAuthToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { appLink, sendEmail } from "@/lib/email";
import { isEmailConfigured } from "@/lib/env";
import { forgotPasswordSchema } from "@/lib/validation/schemas";

/**
 * Email a password-reset link. The response is identical whether or not the
 * account exists. Without email configured, administrators issue reset links
 * from Administration → Users instead.
 */
export const POST = withApi(async (req) => {
  await enforceRateLimit(`forgot:${clientIp(req)}`, 10, 3600);
  const body = await parseBody(req, forgotPasswordSchema);
  if (!isEmailConfigured()) return ok({ emailEnabled: false });
  const sql = db();
  const [user] = await sql<{ id: string; is_active: boolean }[]>`select id, is_active from users where lower(email) = ${body.email}`;
  if (user?.is_active) {
    const token = await issueAuthToken(sql, user.id, "reset");
    await sendEmail(body.email, "Reset your RIXA AI STUDIO password", "Reset your password", "Someone asked to reset the password for this account. The link works once and expires in 2 hours. If it wasn't you, ignore this email.", { label: "Choose a new password", url: appLink(`/reset-password?token=${token}`) });
  }
  return ok({ emailEnabled: true });
});
