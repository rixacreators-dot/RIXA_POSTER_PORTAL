import { ApiError, isUuid, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { removeFiles } from "@/lib/storage/assets";

/** Storage usage and recent assets for an organization (?organizationId=&kind=). */
export const GET = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const sp = searchParams(req);
  const organizationId = sp.get("organizationId");
  if (!isUuid(organizationId) || !canManageOrganization(user, organizationId)) throw new ApiError(403, "Administrator access required.");
  const kind = sp.get("kind");
  const totals = await sql<{ kind: string; count: number; bytes: number }[]>`
    select kind, count(*)::int as count, coalesce(sum(size_bytes), 0)::int8 as bytes from uploaded_assets where organization_id = ${organizationId} group by kind`;
  const recent = await sql`
    select id, kind, public_url, mime_type, size_bytes, width, height, original_name, project_id, created_at
    from uploaded_assets where organization_id = ${organizationId} ${kind ? sql`and kind::text = ${kind}` : sql``}
    order by created_at desc limit 60`;
  const byKind = Object.fromEntries(totals.map((t) => [t.kind, { count: t.count, bytes: t.bytes }]));
  return ok({ byKind, totalBytes: totals.reduce((s, t) => s + t.bytes, 0), totalFiles: totals.reduce((s, t) => s + t.count, 0), recent });
});

/** Delete an asset (?id=) — the stored object is removed from R2 too. */
export const DELETE = withApi(async (req) => {
  const { user, sql } = await requireApiUser();
  const id = searchParams(req).get("id");
  if (!isUuid(id)) throw new ApiError(400, "id is required.");
  const [asset] = await sql<{ id: string; organization_id: string; storage_path: string; public_url: string }[]>`select id, organization_id, storage_path, public_url from uploaded_assets where id = ${id}`;
  if (!asset) throw new ApiError(404, "Asset not found.");
  if (!canManageOrganization(user, asset.organization_id)) throw new ApiError(403, "Administrator access required.");
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from poster_layers
    where organization_id = ${asset.organization_id} and (props->>'src' = ${asset.public_url} or props->>'imageUrl' = ${asset.public_url})`;
  if (n > 0) throw new ApiError(409, `This image is used in ${n} poster layer(s). Replace it there first.`);
  const [{ refs }] = await sql<{ refs: number }[]>`
    select (select count(*) from organizations where logo_url = ${asset.public_url} or qr_url = ${asset.public_url} or header_url = ${asset.public_url})
         + (select count(*) from schools where logo_url = ${asset.public_url})
         + (select count(*) from departments where logo_url = ${asset.public_url}) as refs`;
  if (Number(refs) > 0) throw new ApiError(409, "This image is part of the official branding (a logo or the QR code). Replace it in Branding first.");
  await sql`delete from uploaded_assets where id = ${id}`;
  await removeFiles([asset.storage_path]);
  await logActivity({ organizationId: asset.organization_id, actorId: user.id, action: "asset.deleted", entityType: "uploaded_asset", entityId: id });
  return ok({ deleted: true });
});
