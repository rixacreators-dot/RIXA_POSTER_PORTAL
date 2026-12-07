import { z } from "zod";
import { ApiError, assertUuid, ok, parseBody, requireApiUser, withApi } from "@/lib/api/http";
import { logActivity } from "@/lib/api/activity";
import { canViewProject } from "@/lib/auth/permissions";
import { loadDesignAccess } from "@/lib/db/helpers";

const schema = z.object({ format: z.enum(["png", "jpg", "pdf"]), scale: z.number().min(0.25).max(8) });

/** Record an export (exports render client-side from the editable layers). */
export const POST = withApi(async (req, ctx: RouteContext<"/api/designs/[id]/download">) => {
  const id = assertUuid((await ctx.params).id, "Design");
  const { user, sql } = await requireApiUser();
  const body = await parseBody(req, schema);
  const design = await loadDesignAccess(sql, id);
  if (!canViewProject(user, design)) throw new ApiError(404, "Design not found.");
  await sql`update poster_designs set download_count = download_count + 1 where id = ${id}`;
  await logActivity({ organizationId: design.organization_id, actorId: user.id, action: "design.downloaded", entityType: "poster_design", entityId: id, metadata: { ...body, projectId: design.project_id } });
  return ok({ recorded: true });
});
