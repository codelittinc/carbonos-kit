import * as next_dist_server_web_types from 'next/dist/server/web/types';
import { NextRequest, NextFetchEvent } from 'next/server';
import { a as PathRule } from './paths-BGsq7M_F.js';
export { P as PATHNAME_HEADER } from './paths-BGsq7M_F.js';

interface CarbonProxyOptions {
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
declare function carbonProxy(options?: CarbonProxyOptions): (request: NextRequest, event: NextFetchEvent) => void | Response | Promise<next_dist_server_web_types.NextMiddlewareResult> | null;
/**
 * The matcher every app can start from: everything but Next's own assets and
 * files with an extension, which would each cost a session lookup.
 */
declare const CARBON_PROXY_MATCHER: string[];

export { CARBON_PROXY_MATCHER, type CarbonProxyOptions, carbonProxy };
