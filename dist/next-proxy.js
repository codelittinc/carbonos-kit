import {
  PATHNAME_HEADER,
  isClerkConfigured,
  matchesPath,
  signInUrl
} from "./chunk-TSZJWZHH.js";

// src/next/proxy.ts
import { NextResponse } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
function carbonProxy(options = {}) {
  const signInPath = options.signInPath ?? "/sign-in";
  const open = [
    signInPath,
    options.signOutPath ?? "/sign-out",
    options.deniedPath ?? "/denied",
    ...options.publicPaths ?? []
  ];
  const sessionless = options.sessionlessPaths ?? [];
  const api = options.apiPaths ?? ["/api"];
  const pass = (request) => {
    const headers = new Headers(request.headers);
    headers.set(PATHNAME_HEADER, request.nextUrl.pathname);
    return NextResponse.next({ request: { headers } });
  };
  const wall = (request) => {
    const { pathname, search } = request.nextUrl;
    if (matchesPath(pathname, api)) {
      return NextResponse.json({ error: "Not signed in.", code: "not_signed_in" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    const target = new URL(signInUrl(signInPath, `${pathname}${search}`), url);
    return NextResponse.redirect(target);
  };
  const withClerk = isClerkConfigured() ? clerkMiddleware(
    async (auth, request) => {
      if (matchesPath(request.nextUrl.pathname, open)) return pass(request);
      if (!(await auth()).userId) return wall(request);
      return pass(request);
    },
    { signInUrl: signInPath }
  ) : null;
  return function proxy(request, event) {
    const { pathname } = request.nextUrl;
    if (matchesPath(pathname, sessionless)) return pass(request);
    if (!withClerk) return matchesPath(pathname, open) ? pass(request) : wall(request);
    return withClerk(request, event);
  };
}
var CARBON_PROXY_MATCHER = ["/((?!_next/static|_next/image|.*\\.[^/]+$).*)"];
export {
  CARBON_PROXY_MATCHER,
  PATHNAME_HEADER,
  carbonProxy
};
//# sourceMappingURL=next-proxy.js.map