/**
 * Path rules for the session wall. These lists are the difference between
 * "signed-in people only" and "anyone on the internet", so they are matched
 * strictly and tested directly.
 */
type PathRule = string | RegExp;
/**
 * Set on the REQUEST by the Next proxy, so server components can read which
 * page is rendering. Overwritten on every request, so a client cannot forge it.
 */
declare const PATHNAME_HEADER = "x-carbon-pathname";
/**
 * Whether `pathname` is one of `rules`. A string matches itself and anything
 * under it, on segment boundaries only: `/book` opens `/book/abc`, never
 * `/bookings`. A RegExp is tested against the whole pathname.
 */
declare function matchesPath(pathname: string, rules: readonly PathRule[]): boolean;
/**
 * A callback destination that can only ever be a path on this app: anything
 * absolute, protocol-relative (`//evil.example`), backslashed or pointing back
 * at an auth page becomes `/`, so a crafted sign-in link cannot bounce
 * somebody off-site or into a loop.
 */
declare function safeCallbackPath(raw: string | null | undefined, authPaths?: readonly string[]): string;
/** `/sign-in?callbackUrl=<here>`, leaving the callback off for the home page. */
declare function signInUrl(signInPath: string, callback: string | null | undefined): string;

export { PATHNAME_HEADER as P, signInUrl as b, matchesPath as m, safeCallbackPath as s };
export type { PathRule as a };
