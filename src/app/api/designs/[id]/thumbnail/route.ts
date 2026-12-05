import { ApiError, ok, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { sniffMime, storeFile } from "@/lib/storage/assets";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";

/**
 * Cache a client-rendered preview so galleries don't re-render every poster.
 * Thumbnails are derived data; any viewer may refresh a missing one.
 */
export const POST = withApi(async (req, ctx: RouteContext<"/api/designs/[id]/thumbnail">) => {
  const { id } = await ctx.params;
  const { user, supabase } = await requireApiUser();
  if (!hasServiceRole()) throw new ApiError(503, "Thumbnail storage is not configured.");
  await enforceRateLimit(`thumb:${user.id}`, 120, 600);
  const { data: design } = await supabase.from("poster_designs").select("id, organization_id, thumbnail_url").eq("id", id).maybeSingle();
  if (!design) throw new ApiError(404, "Design not found.");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "Attach the thumbnail as 'file'.");
  if (file.size > 1_500_000) throw new ApiError(413, "Thumbnail is too large.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (mime !== "image/jpeg" && mime !== "image/webp" && mime !== "image/png") throw new ApiError(415, "Thumbnail must be JPEG, PNG or WebP.");

  const stored = await storeFile(design.organization_id, "thumbnails", bytes, mime);
  await createAdminClient().from("poster_designs").update({ thumbnail_url: stored.publicUrl }).eq("id", id);
  return ok({ thumbnailUrl: stored.publicUrl });
});
