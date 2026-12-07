import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/lib/env";

const SESSION_COOKIE = "cc_session";
const PUBLIC_PATHS = ["/", "/login", "/signup", "/setup", "/forgot-password", "/reset-password"];

const isPublic = (path: string) => PUBLIC_PATHS.some((p) => path === p || (p !== "/" && path.startsWith(`${p}/`)));

/**
 * Sends visitors to /setup until DATABASE_URL is configured, and to /login when
 * there is no session cookie. This is only a fast pre-check: pages and API routes
 * validate the session against the database themselves.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!isDatabaseConfigured()) {
    return path === "/setup" ? NextResponse.next() : NextResponse.redirect(new URL("/setup", request.url));
  }
  if (!request.cookies.get(SESSION_COOKIE)?.value && !isPublic(path)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|assets|templates|fonts|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
