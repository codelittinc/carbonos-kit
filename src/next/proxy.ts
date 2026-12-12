import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { isClerkConfigured } from "../core/identity";
import { matchesPath, PATHNAME_HEADER, signInUrl, type PathRule } from "../core/paths";

export { PATHNAME_HEADER };

export interface CarbonProxyOptions {
  /** Default `/sign-in`. Always public, with `/sign-out` and `/denied`. */
  signInPath?: string;
  signOutPath?: string;
  deniedPath?: string;
  /**
   * Paths anybody may open: Clerk still runs (so a signed-in visitor is
   * recognised) but nobody is sent to sign in. Matched on segment boundaries.
   */
  publicPaths?: readonly PathRule[];
  /**
   * Paths that authenticate themselves — a bearer token, a cron secret, a
   * signed URL, a webhook signature — so Clerk never runs on them at all.
   */
  sessionlessPaths?: readonly PathRule[];
  /**
   * What a signed-out request to an API path gets. Default: `/api/` answers
   * 401 JSON (a fetch cannot follow a sign-in redirect usefully); anything
   * else is redirected to sign in.
   */
  apiPaths?: readonly PathRule[];
}

/**
 * The session wall, in `proxy.ts`:
 *
 *     export default carbonProxy({ publicPaths: ["/book"], sessionlessPaths: [/^\/api\/cron\//] });
 *
 * It answers only "is somebody signed in". Whether they may use the app, and
 * as what, is decided on each page's first line (`requireSession`): Next
 * renders a layout and its page concurrently, so nothing upstream of the page
 * can stop the page's own queries from running.
 *
 * It does not use `auth.protect()`, which answers a signed-out request with a
 * 404 rewrite that tells a locked-out person nothing.
 *
 * Without Clerk keys it never builds Clerk (which throws on every request);
 * the wall still stands, and the sign-in page explains that sign-in is not set
 * up here.
 */
export function carbonProxy(options: CarbonProxyOptions = {}) {
  const signInPath = options.signInPath ?? "/sign-in";
  const open: PathRule[] = [
    signInPath,
    options.signOutPath ?? "/sign-out",
    options.deniedPath ?? "/denied",
    ...(options.publicPaths ?? []),
  ];
  const sessionless = options.sessionlessPaths ?? [];
  const api = options.apiPaths ?? ["/api"];

  const pass = (request: NextRequest) => {
    const headers = new Headers(request.headers);
    // Overwritten every time, so a client cannot forge it.
    headers.set(PATHNAME_HEADER, request.nextUrl.pathname);
    return NextResponse.next({ request: { headers } });
  };

  const wall = (request: NextRequest) => {
    const { pathname, search } = request.nextUrl;
    if (matchesPath(pathname, api)) {
      return NextResponse.json({ error: "Not signed in.", code: "not_signed_in" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    const target = new URL(signInUrl(signInPath, `${pathname}${search}`), url);
    return NextResponse.redirect(target);
  };

  const withClerk = isClerkConfigured()
    ? clerkMiddleware(
        async (auth, request) => {
          if (matchesPath(request.nextUrl.pathname, open)) return pass(request);
          if (!(await auth()).userId) return wall(request);
          return pass(request);
        },
        { signInUrl: signInPath },
      )
    : null;

  return function proxy(request: NextRequest, event: NextFetchEvent) {
    const { pathname } = request.nextUrl;
    if (matchesPath(pathname, sessionless)) return pass(request);
    if (!withClerk) return matchesPath(pathname, open) ? pass(request) : wall(request);
    return withClerk(request, event);
  };
}

/**
 * The matcher every app can start from: everything but Next's own assets and
 * files with an extension, which would each cost a session lookup.
 */
export const CARBON_PROXY_MATCHER = ["/((?!_next/static|_next/image|.*\\.[^/]+$).*)"];
