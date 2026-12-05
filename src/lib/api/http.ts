import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/permissions";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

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

/** Uniform error handling for route handlers. */
export function withApi<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      if (!isSupabaseConfigured()) return fail(503, "Supabase is not configured. See /setup.");
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) return fail(err.status, err.message, err.details);
      if (err instanceof ZodError) {
        return fail(400, "Validation failed", err.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      }
      console.error("[api] unhandled error", err);
      return fail(500, "Something went wrong. Please try again.");
    }
  };
}

export async function requireApiUser(): Promise<{ user: SessionUser; supabase: Awaited<ReturnType<typeof createClient>> }> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "Please sign in to continue.");
  const supabase = await createClient();
  return { user, supabase };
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

/** Turn a Supabase/PostgREST error into an ApiError with a safe message. */
export function dbError(error: { message: string; code?: string } | null, fallback = "Database operation failed.") {
  if (!error) return;
  if (error.code === "23505") throw new ApiError(409, "A record with these details already exists.");
  if (error.code === "23503") throw new ApiError(409, "This record is referenced by other data.");
  if (error.code === "42501" || error.code === "PGRST301") throw new ApiError(403, "You do not have permission for this action.");
  if (error.code === "PGRST116") throw new ApiError(404, "Record not found.");
  console.error("[db]", error);
  throw new ApiError(500, fallback);
}
