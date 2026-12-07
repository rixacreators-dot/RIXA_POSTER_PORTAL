import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/permissions";
import { db, pgCode, type Sql } from "@/lib/db";
import { isDatabaseConfigured } from "@/lib/env";

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly details?: unknown) {
    super(message);
  }
}

export const ok = <T,>(data: T, init?: ResponseInit) => NextResponse.json({ data }, init);

export function fail(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: { message, details } }, { status });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Map database errors to safe API errors (no SQL details leak to clients). */
function fromDatabase(err: unknown): ApiError | null {
  switch (pgCode(err)) {
    case "23505":
      return new ApiError(409, "A record with these details already exists.");
    case "23503":
      return new ApiError(409, "This record is referenced by other data, or refers to something that no longer exists.");
    case "23514":
    case "22P02":
    case "22001":
      return new ApiError(400, "Some values are not valid.");
    case "40001":
      return new ApiError(409, "This item was changed elsewhere. Reload to get the latest version.");
    case "P0002":
      return new ApiError(404, "Record not found.");
    default:
      return null;
  }
}

/** Uniform error handling for route handlers. */
export function withApi<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      if (!isDatabaseConfigured()) return fail(503, "The database is not configured. See /setup.");
      return await handler(req, ctx);
    } catch (err) {
      unstable_rethrow(err); // let Next.js handle its own control-flow errors (prerendering, redirects)
      if (err instanceof ApiError) return fail(err.status, err.message, err.details);
      if (err instanceof ZodError) {
        return fail(400, "Validation failed", err.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      }
      const mapped = fromDatabase(err);
      if (mapped) return fail(mapped.status, mapped.message);
      console.error("[api] unhandled error", err);
      return fail(500, "Something went wrong. Please try again.");
    }
  };
}

export async function requireApiUser(): Promise<{ user: SessionUser; sql: Sql }> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "Please sign in to continue.");
  return { user, sql: db() };
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.");
  }
  return schema.parse(json);
}

export function searchParams(req: Request) {
  return new URL(req.url).searchParams;
}

export const isUuid = (v: string | null | undefined): v is string => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Throw 404 unless the id is a UUID (avoids database cast errors on bad ids). */
export function assertUuid(v: string, what = "Record"): string {
  if (!isUuid(v)) throw new ApiError(404, `${what} not found.`);
  return v;
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
