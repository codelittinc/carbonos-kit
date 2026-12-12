/**
 * Path rules for the session wall. These lists are the difference between
 * "signed-in people only" and "anyone on the internet", so they are matched
 * strictly and tested directly.
 */

export type PathRule = string | RegExp;

/**
 * Set on the REQUEST by the Next proxy, so server components can read which
 * page is rendering. Overwritten on every request, so a client cannot forge it.
 */
export const PATHNAME_HEADER = "x-carbon-pathname";

/**
 * Whether `pathname` is one of `rules`. A string matches itself and anything
 * under it, on segment boundaries only: `/book` opens `/book/abc`, never
 * `/bookings`. A RegExp is tested against the whole pathname.
 */
export function matchesPath(pathname: string, rules: readonly PathRule[]): boolean {
  return rules.some((rule) => {
    if (typeof rule !== "string") return rule.test(pathname);
    const prefix = rule.replace(/\/+$/, "") || "/";
    if (prefix === "/") return pathname === "/";
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
  });
}

/**
 * A callback destination that can only ever be a path on this app: anything
 * absolute, protocol-relative (`//evil.example`), backslashed or pointing back
 * at an auth page becomes `/`, so a crafted sign-in link cannot bounce
 * somebody off-site or into a loop.
 */
export function safeCallbackPath(raw: string | null | undefined, authPaths: readonly string[] = []): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  let url: URL;
  try {
    url = new URL(raw, "http://local.invalid");
  } catch {
    return "/";
  }
  if (url.origin !== "http://local.invalid") return "/";
  if (matchesPath(url.pathname, authPaths)) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `/sign-in?callbackUrl=<here>`, leaving the callback off for the home page. */
export function signInUrl(signInPath: string, callback: string | null | undefined): string {
  const destination = callback && callback !== "/" ? callback : null;
  return destination ? `${signInPath}?callbackUrl=${encodeURIComponent(destination)}` : signInPath;
}
