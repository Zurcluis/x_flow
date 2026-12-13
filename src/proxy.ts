import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE = "xflow_session";

const PUBLIC_PREFIXES = [
  "/portal/",
  "/quotes/public/",
  "/checkins/report/",
  "/qc/certificate/",
  "/warranties/certificate/",
  "/feedback/",
  "/api/marketing/media/",
  "/api/marketing/manifest/",
];

function isPublicPath(pathname: string): boolean {
  if (
    pathname === "/login" ||
    pathname === "/api/health" ||
    pathname === "/api/proposals" ||
    pathname === "/api/site/content" ||
    pathname.startsWith("/api/site/assets/") ||
    pathname === "/api/cron/inbox-sync" ||
    pathname === "/api/cron/calendar-sync" ||
    pathname === "/api/cron/leads-sync" ||
    pathname === "/api/webhooks/google-calendar" ||
    pathname === "/api/webhooks/meta-leads" ||
    pathname === "/api/webhooks/whatsapp"
  ) {
    return true;
  }
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicPath(pathname)) {
    const response = NextResponse.next();
    if (PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  }

  if (!request.cookies.has(SESSION_COOKIE)) {
    const next = encodeURIComponent(pathname + search);
    return NextResponse.redirect(new URL(`/login?next=${next}`, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/data|favicon.ico|manifest.json|robots.txt|sitemap.xml|catalogos/|models/|mediapipe/).*)",
  ],
};
