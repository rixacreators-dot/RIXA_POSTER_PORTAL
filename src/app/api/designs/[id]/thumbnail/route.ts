import { ApiError, assertUuid, ok, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { canViewProject } from "@/lib/auth/permissions";
import { loadDesignAccess } from "@/lib/db/helpers";
import { removeFiles, sniffMime, storeFile } from "@/lib/storage/assets";

/**
 * Cache a client-rendered preview so galleries don't re-render every poster.
 * Thumbnails are derived data; any viewer may refresh a missing one.
 */
export const POST = withApi(async (req, ctx: RouteContext<"/api/designs/[id]/thumbnail">) => {
  const id = assertUuid((await ctx.params).id, "Design");
  const { user, sql } = await requireApiUser();
  await enforceRateLimit(`thumb:${user.id}`, 120, 600);
  const d = await loadDesignAccess(sql, id);
  if (!canViewProject(user, d)) throw new ApiError(404, "Design not found.");

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "Send the file as multipart/form-data.");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "Attach the thumbnail as 'file'.");
  if (file.size > 1_500_000) throw new ApiError(413, "Thumbnail is too large.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (mime !== "image/jpeg" && mime !== "image/webp" && mime !== "image/png") throw new ApiError(415, "Thumbnail must be JPEG, PNG or WebP.");

  const stored = await storeFile(d.organization_id, "thumbnails", bytes, mime);
  const [prev] = await sql<{ thumbnail_path: string | null }[]>`select thumbnail_path from poster_designs where id = ${id}`;
  await sql`update poster_designs set thumbnail_url = ${stored.publicUrl}, thumbnail_path = ${stored.path} where id = ${id}`;
  if (prev?.thumbnail_path) await removeFiles([prev.thumbnail_path]);
  return ok({ thumbnailUrl: stored.publicUrl });
});
