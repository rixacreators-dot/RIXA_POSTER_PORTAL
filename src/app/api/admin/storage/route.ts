import { ApiError, dbError, ok, requireApiUser, searchParams, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canManageOrganization } from "@/lib/auth/permissions";
import { removeFiles } from "@/lib/storage/assets";

/** Storage usage and recent assets for an organization (?organizationId=). */
export const GET = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const organizationId = searchParams(req).get("organizationId");
  if (!organizationId || !canManageOrganization(user, organizationId)) throw new ApiError(403, "Administrator access required.");
  const kind = searchParams(req).get("kind");
  const { data: all, error } = await supabase.from("uploaded_assets").select("kind, size_bytes").eq("organization_id", organizationId).limit(50000);
  dbError(error);
  const byKind: Record<string, { count: number; bytes: number }> = {};
  for (const a of all ?? []) {
    byKind[a.kind] ??= { count: 0, bytes: 0 };
    byKind[a.kind].count += 1;
    byKind[a.kind].bytes += Number(a.size_bytes);
  }
  let q = supabase.from("uploaded_assets").select("id, kind, public_url, mime_type, size_bytes, width, height, original_name, project_id, created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(60);
  if (kind) q = q.eq("kind", kind);
  const { data: recent } = await q;
  return ok({ byKind, totalBytes: Object.values(byKind).reduce((s, v) => s + v.bytes, 0), totalFiles: (all ?? []).length, recent: recent ?? [] });
});

/** Delete an asset (?id=) — the storage object is removed too. */
export const DELETE = withApi(async (req) => {
  const { user, supabase } = await requireApiUser();
  const id = searchParams(req).get("id");
  if (!id) throw new ApiError(400, "id is required.");
  const { data: asset } = await supabase.from("uploaded_assets").select("id, organization_id, storage_path, public_url").eq("id", id).maybeSingle();
  if (!asset) throw new ApiError(404, "Asset not found.");
  if (!canManageOrganization(user, asset.organization_id)) throw new ApiError(403, "Administrator access required.");
  const { count } = await supabase.from("poster_layers").select("id", { count: "exact", head: true }).eq("organization_id", asset.organization_id).or(`props->>src.eq."${asset.public_url}",props->>imageUrl.eq."${asset.public_url}"`);
  if ((count ?? 0) > 0) throw new ApiError(409, `This image is used in ${count} poster layer(s). Replace it there first.`);
  const { error } = await supabase.from("uploaded_assets").delete().eq("id", id);
  dbError(error, "Could not delete the asset.");
  await removeFiles([asset.storage_path]);
  await logActivity(supabase, { organizationId: asset.organization_id, actorId: user.id, action: "asset.deleted", entityType: "uploaded_asset", entityId: id });
  return ok({ deleted: true });
});
