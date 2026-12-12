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
import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  chromeFrom,
  clerkPersonFrom,
  createGatekeeperClient,
  decideAccess,
  denialCopy,
  isDenial,
  normalizeBaseUrl,
  signInUrl,
  type CarbonAccess,
  type CarbonChrome,
  type CarbonDenial,
  type ClerkPerson,
  type ClerkUserLike,
  type GatekeeperMe,
  type GatekeeperResult,
} from "../core";

export interface ExpressAuthorizeContext {
  person: ClerkPerson;
  req: Request;
  /** This request's Gatekeeper answer, asked at most once. */
  me: () => Promise<GatekeeperResult<GatekeeperMe>>;
  gatekeeper: (options?: { roles?: readonly string[] }) => Promise<CarbonAccess | CarbonDenial>;
}

/** How the session is read. Default: `@clerk/express`; the tests pass fakes. */
export interface ClerkExpressDeps {
  getAuth: (req: Request) => { userId: string | null; getToken: () => Promise<string | null> };
  getUser: (userId: string) => Promise<ClerkUserLike | null>;
}

export interface CarbonExpressConfig<TViewer> {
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

type Resolved<TViewer> = { viewer: TViewer } | { denial: CarbonDenial };

const STATE = Symbol.for("carbonos-kit.session");

export function createCarbonExpress<TViewer = CarbonAccess>(config: CarbonExpressConfig<TViewer>) {
  const signInPath = config.signInPath ?? "/sign-in";
  const gatekeeperUrl = () => normalizeBaseUrl(config.gatekeeperUrl ?? process.env.GATEKEEPER_URL);
  const onError = config.onError ?? ((e: unknown) => console.error("[carbonos-kit]", e));

  let clerkDeps: Promise<ClerkExpressDeps> | null = null;
  const clerk = () =>
    config.clerk
      ? Promise.resolve(config.clerk)
      : (clerkDeps ??= import("@clerk/express").then(
          (m): ClerkExpressDeps => ({
            getAuth: (req) => m.getAuth(req) as ReturnType<ClerkExpressDeps["getAuth"]>,
            getUser: (id) => m.clerkClient.users.getUser(id) as unknown as Promise<ClerkUserLike>,
          }),
        ));

  interface State {
    person: Promise<ClerkPerson | CarbonDenial>;
    me?: Promise<GatekeeperResult<GatekeeperMe>>;
    resolved?: Promise<Resolved<TViewer>>;
  }

  function state(req: Request): State {
    const holder = req as unknown as Record<symbol, State | undefined>;
    const existing = holder[STATE];
    if (existing) return existing;
    const created: State = { person: readPerson(req) };
    holder[STATE] = created;
    return created;
  }

  async function readPerson(req: Request): Promise<ClerkPerson | CarbonDenial> {
    let deps: ClerkExpressDeps;
    try {
      deps = await clerk();
    } catch (error) {
      onError(error);
      return { reason: "unconfigured" };
    }
    const { userId } = deps.getAuth(req);
    if (!userId) return { reason: "signed-out" };
    try {
      return clerkPersonFrom(await deps.getUser(userId));
    } catch (error) {
      onError(error);
      return { reason: "unavailable", email: null };
    }
  }

  function me(req: Request): Promise<GatekeeperResult<GatekeeperMe>> {
    const s = state(req);
    s.me ??= clerk().then((deps) =>
      createGatekeeperClient({
        baseUrl: gatekeeperUrl(),
        app: config.app,
        getToken: () => deps.getAuth(req).getToken(),
        fetch: config.fetch,
      }).me(),
    );
    return s.me;
  }

  /** The viewer or the denial for this request; memoised on it. Never throws. */
  function resolve(req: Request): Promise<Resolved<TViewer>> {
    const s = state(req);
    s.resolved ??= (async (): Promise<Resolved<TViewer>> => {
      try {
        const person = await s.person;
        if (isDenial(person)) return { denial: person };
        const gatekeeper = async (options?: { roles?: readonly string[] }) =>
          decideAccess(await me(req), { email: person.email, roles: options?.roles }, gatekeeperUrl() !== null);
        const authorize =
          config.authorize ?? ((ctx: ExpressAuthorizeContext) => ctx.gatekeeper() as Promise<TViewer | CarbonDenial>);
        const verdict = await authorize({ person, req, me: () => me(req), gatekeeper });
        return isDenial(verdict) ? { denial: verdict } : { viewer: verdict };
      } catch (error) {
        onError(error);
        return { denial: { reason: "unavailable", email: null } };
      }
    })();
    return s.resolved;
  }

  function refuse(req: Request, res: Response, denial: CarbonDenial): void {
    const signedOut = denial.reason === "signed-out" || denial.reason === "unconfigured";
    const back = req.get("referer") ?? req.originalUrl;
    const target = signInUrl(signInPath, wantsHtml(req) ? req.originalUrl : pathOf(back));
    // A browser navigating can follow a redirect; a fetch() cannot, usefully.
    if (signedOut && wantsHtml(req)) {
      res.redirect(302, target);
      return;
    }
    const { title, body } = denialCopy(denial, config.appName);
    res.status(signedOut ? 401 : denial.reason === "unavailable" ? 503 : 403).json({
      error: body,
      title,
      code: denial.reason === "app" ? denial.code : denial.reason,
      ...(signedOut ? { signInUrl: target } : {}),
    });
  }

  /**
   * The gate. Admits a viewer that passes `check` and puts it on the request
   * (`viewerOf`); answers anybody else: a browser navigation that is signed
   * out is redirected to sign in, everything else gets JSON with the reason.
   */
  function gate(check?: (viewer: TViewer) => boolean | CarbonDenial): RequestHandler {
    return (req: Request, res: Response, next: NextFunction) => {
      resolve(req).then(async (result) => {
        if ("denial" in result) return refuse(req, res, result.denial);
        if (check) {
          const verdict = check(result.viewer);
          if (verdict !== true) {
            const person = await state(req).person;
            const email = isDenial(person) ? "" : person.email;
            return refuse(req, res, verdict === false ? { reason: "no-role", email } : verdict);
          }
        }
        res.locals.carbonViewer = result.viewer;
        next();
      }, next);
    };
  }

  /** The viewer `gate()` admitted. Only inside a gated handler. */
  function viewerOf(res: Response): TViewer {
    if (!("carbonViewer" in res.locals)) throw new Error("viewerOf() outside a carbon.gate() handler");
    return res.locals.carbonViewer as TViewer;
  }

  /**
   * `GET` the shared header's data for the SPA: who is signed in, their apps
   * and their saved theme. Refused like `gate()`; a Gatekeeper outage
   * still answers, with the launcher marked failed.
   */
  function chromeRoute(): RequestHandler {
    return (req: Request, res: Response, next: NextFunction) => {
      resolve(req).then(async (result) => {
        if ("denial" in result) return refuse(req, res, result.denial);
        const person = await state(req).person;
        if (isDenial(person)) return refuse(req, res, person);
        const answer = await me(req).catch(() => null);
        const chrome: CarbonChrome = chromeFrom({
          app: { key: config.app, name: config.appName },
          person,
          me: answer,
          // No Clerk in an SPA's browser to sign logo requests: initials.
          gatekeeperUrl: null,
        });
        res.set("Cache-Control", "private, no-store").json(chrome);
      }, next);
    };
  }

  return { resolve, gate, viewerOf, chromeRoute, me };
}

function wantsHtml(req: Request): boolean {
  return (req.headers.accept ?? "").includes("text/html");
}

function pathOf(url: string): string {
  try {
    const u = new URL(url, "http://local.invalid");
    return `${u.pathname}${u.search}`;
  } catch {
    return "/";
  }
}
