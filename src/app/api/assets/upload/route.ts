import { z } from "zod";
import { ApiError, ok, requireApiUser, withApi } from "@/lib/api/http";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { isOrgMember } from "@/lib/auth/permissions";
import { serverEnv } from "@/lib/env";
import { imageSize, isSafeSvg, sniffMime, storeFile } from "@/lib/storage/assets";

const fieldsSchema = z.object({
  organizationId: z.string().uuid(),
  projectId: z.string().uuid().nullable(),
  kind: z.enum(["person_photo", "achievement_photo", "event_photo", "logo", "supporting", "background", "qr", "header"]),
});

/** Validated image upload (magic-byte type check, size limit, SVG sanitisation) stored in Cloudflare R2. */
export const POST = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  await enforceRateLimit(`upload:${user.id}`, 80, 600);

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "Send the file as multipart/form-data.");
  });
  const fields = fieldsSchema.parse({ organizationId: form.get("organizationId"), projectId: form.get("projectId") || null, kind: form.get("kind") });
  if (!isOrgMember(user, fields.organizationId)) throw new ApiError(403, "You are not a member of this organization.");
  if (fields.projectId) {
    const [p] = await sql`select 1 from poster_projects where id = ${fields.projectId} and organization_id = ${fields.organizationId}`;
    if (!p) throw new ApiError(400, "That poster does not belong to this organization.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No file was attached.");
  const { maxUploadBytes } = serverEnv();
  if (file.size === 0) throw new ApiError(400, "The file is empty.");
  if (file.size > maxUploadBytes) throw new ApiError(413, `Images must be smaller than ${Math.round(maxUploadBytes / 1024 / 1024)} MB.`);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime || mime === "application/pdf") throw new ApiError(415, "Upload a PNG, JPEG or WebP image (SVG is accepted for logos).");
  if (mime === "image/svg+xml" && (fields.kind !== "logo" || !isSafeSvg(bytes))) throw new ApiError(415, "SVG files are only accepted for logos and must not contain scripts or external references.");

  const size = mime === "image/svg+xml" ? null : imageSize(bytes, mime);
  if (size && (size.width < 64 || size.height < 64)) throw new ApiError(422, "The image is too small. Use at least 64 × 64 pixels.");
  if (size && size.width * size.height > 60_000_000) throw new ApiError(422, "The image resolution is too large (max 60 megapixels).");

  const stored = await storeFile(fields.organizationId, `uploads/${fields.kind}`, bytes, mime);
  const [asset] = await sql`
    insert into uploaded_assets (organization_id, project_id, uploaded_by, kind, storage_path, public_url, mime_type, size_bytes, width, height, original_name)
    values (${fields.organizationId}, ${fields.projectId}, ${user.id}, ${fields.kind}, ${stored.path}, ${stored.publicUrl}, ${mime}, ${bytes.byteLength},
            ${size?.width ?? null}, ${size?.height ?? null}, ${file.name.slice(0, 200)})
    returning id, public_url, kind, width, height, mime_type, size_bytes, original_name`;
  return ok(asset, { status: 201 });
});
