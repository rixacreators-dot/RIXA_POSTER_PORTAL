import { z } from "zod";
import { ApiError, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { isOrgMember } from "@/lib/auth/permissions";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { posterContentSchema } from "@/lib/validation/schemas";
import { createDesignBrief } from "@/modules/ai/design-brief";
import { DEFAULT_AI_SETTINGS, resolveLlm } from "@/modules/ai/providers";
import { loadAiSettings } from "@/modules/ai/settings";

const schema = z.object({ organizationId: z.string().uuid(), content: posterContentSchema });

/** Preview the AI design brief (category, tone, kicker, motifs) for the given content. */
export const POST = withApi(async (req) => {
  const { user } = await requireApiUser();
  const body = await parseBody(req, schema);
  if (!isOrgMember(user, body.organizationId)) throw new ApiError(403, "You are not a member of this organization.");
  await enforceRateLimit(`brief:${user.id}`, 30, 3600);
  const settings = hasServiceRole() ? await loadAiSettings(createAdminClient(), body.organizationId) : DEFAULT_AI_SETTINGS;
  const llm = resolveLlm(settings);
  const result = await createDesignBrief(body.content, llm, `${user.id}:${Date.now()}`);
  return ok({ brief: result.brief, warnings: result.warnings, mode: llm ? "ai" : "demo", usage: result.usage });
});
