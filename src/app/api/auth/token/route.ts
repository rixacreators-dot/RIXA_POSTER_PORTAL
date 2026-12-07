import { ApiError, clientIp, ok, searchParams, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { peekAuthToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";

/** Describe an invitation/reset link (without consuming it) so the page can greet the person. */
export const GET = withApi(async (req) => {
  await enforceRateLimit(`token:${clientIp(req)}`, 60, 600);
  const token = searchParams(req).get("token") ?? "";
  if (token.length < 20 || token.length > 100) throw new ApiError(400, "Invalid link.");
  const info = await peekAuthToken(db(), token);
  if (!info) throw new ApiError(400, "This link is invalid, has already been used, or has expired.");
  return ok({ purpose: info.purpose, email: info.email, fullName: info.full_name });
});
