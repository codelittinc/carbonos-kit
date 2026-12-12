import { Request, RequestHandler, Response } from 'express';
import { c as ClerkPerson, k as GatekeeperResult, i as GatekeeperMe, C as CarbonAccess, a as CarbonDenial, d as ClerkUserLike } from './identity-CwDjaTNN.js';

/**
 * The Express adapter: the same rules as the Next one, for an API or for the
 * server behind a SPA. Requires `clerkMiddleware()` from `@clerk/express` to
 * have run upstream, so the session can be read.
 *
 *     const carbon = createCarbonExpress({ app: "atlas", appName: "Atlas", authorize });
 *     app.get("/api/carbon/chrome", carbon.chromeRoute());
 *     app.use("/api", carbon.gate());
 *     app.get("/api/admin/*", carbon.gate((v) => v.role === "admin"));
 *     // in a handler: carbon.viewerOf(req)
 */

interface ExpressAuthorizeContext {
    person: ClerkPerson;
    req: Request;
    /** This request's Gatekeeper answer, asked at most once. */
    me: () => Promise<GatekeeperResult<GatekeeperMe>>;
    gatekeeper: (options?: {
        roles?: readonly string[];
    }) => Promise<CarbonAccess | CarbonDenial>;
}
/** How the session is read. Default: `@clerk/express`; the tests pass fakes. */
interface ClerkExpressDeps {
    getAuth: (req: Request) => {
        userId: string | null;
        getToken: () => Promise<string | null>;
    };
    getUser: (userId: string) => Promise<ClerkUserLike | null>;
}
interface CarbonExpressConfig<TViewer> {
    app: string;
    appName: string;
    /** Defaults to `process.env.GATEKEEPER_URL`. */
    gatekeeperUrl?: string | null;
    /**
     * Who may use the app. Default: an active Gatekeeper grant. An app with its
     * own access list (Atlas's `users` table) decides here.
     */
    authorize?: (context: ExpressAuthorizeContext) => Promise<TViewer | CarbonDenial>;
    /** The SPA's sign-in route, for redirects and the 401 body. Default `/sign-in`. */
    signInPath?: string;
    clerk?: ClerkExpressDeps;
    /** Logged, never shown: why a check failed. Default `console.error`. */
    onError?: (error: unknown) => void;
    fetch?: typeof fetch;
}
type Resolved<TViewer> = {
    viewer: TViewer;
} | {
    denial: CarbonDenial;
};
declare function createCarbonExpress<TViewer = CarbonAccess>(config: CarbonExpressConfig<TViewer>): {
    resolve: (req: Request) => Promise<Resolved<TViewer>>;
    gate: (check?: (viewer: TViewer) => boolean | CarbonDenial) => RequestHandler;
    viewerOf: (res: Response) => TViewer;
    chromeRoute: () => RequestHandler;
    me: (req: Request) => Promise<GatekeeperResult<GatekeeperMe>>;
};

export { type CarbonExpressConfig, type ClerkExpressDeps, type ExpressAuthorizeContext, createCarbonExpress };
