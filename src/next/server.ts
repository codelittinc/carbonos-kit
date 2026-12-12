import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import {
  chromeFrom,
  clerkPersonFrom,
  createGatekeeperClient,
  decideAccess,
  isClerkConfigured,
  isDenial,
  normalizeBaseUrl,
  signInUrl,
  type CarbonAccess,
  type CarbonChrome,
  type CarbonDenial,
  type ClerkPerson,
  type GatekeeperMe,
  type GatekeeperResult,
} from "../core";
import { PATHNAME_HEADER } from "../core/paths";

export { CarbonApp, type CarbonAppProps } from "./document";

export interface AuthorizeContext {
  /** Clerk's signed-in person, on a verified primary address. */
  person: ClerkPerson;
  /** This request's Gatekeeper answer: asked at most once, shared with the chrome. */
  me: () => Promise<GatekeeperResult<GatekeeperMe>>;
  /** `decideAccess` on that answer: the shared "holds this app" rule. */
  gatekeeper: (options?: { roles?: readonly string[] }) => Promise<CarbonAccess | CarbonDenial>;
}

export interface CarbonAuthConfig<TViewer> {
  /** This app's access key in Gatekeeper, e.g. `hirelitt`. */
  app: string;
  /** Its display name, e.g. `Hirelitt`. */
  appName: string;
  /** Defaults to `process.env.GATEKEEPER_URL`. */
  gatekeeperUrl?: string | null;
  /**
   * How this app answers its own `/api/me` — Gatekeeper, which cannot call
   * itself over HTTP. Every other app leaves it out and asks Gatekeeper.
   */
  resolveMe?: (person: ClerkPerson) => Promise<GatekeeperResult<GatekeeperMe>>;
  /**
   * Who may use this app, and the viewer the pages get. Default: an active
   * Gatekeeper grant, viewer = `CarbonAccess`. An app with its own rules (a
   * local user row, an allowlist) returns its viewer or a denial here.
   */
  authorize?: (context: AuthorizeContext) => Promise<TViewer | CarbonDenial>;
  signInPath?: string;
  deniedPath?: string;
}

export interface CarbonAuth<TViewer> {
  /** Who is signed in, and whether they may be here. Memoised per request. */
  getSession(): Promise<TViewer | CarbonDenial>;
  /**
   * The gate, on a page's FIRST line. Signed out goes to sign-in (and comes
   * back); refused goes to the denied page with the reason. `check` narrows a
   * page further: return true to admit, a denial or false to refuse.
   */
  requireSession(check?: (viewer: TViewer) => boolean | CarbonDenial): Promise<TViewer>;
  /** The throwing form, for a server action or a route handler that cannot redirect. */
  assertSession(check?: (viewer: TViewer) => boolean | CarbonDenial): Promise<TViewer>;
  /** The header's data, or null for somebody refused or signed out. Never throws. */
  getChrome(): Promise<CarbonChrome | null>;
  /** Clerk's signed-in person, before any app rule. */
  getClerkPerson(): Promise<ClerkPerson | CarbonDenial>;
  readonly appName: string;
  readonly app: string;
}

/** Thrown by `assertSession`. Carries the denial so the caller can answer with it. */
export class CarbonAuthError extends Error {
  constructor(readonly denial: CarbonDenial) {
    super(`Not authorized: ${denial.reason}`);
    this.name = "CarbonAuthError";
  }
}

/**
 * The app's auth, defined once in `lib/auth.ts`:
 *
 *     export const carbon = defineCarbonAuth({ app: "hirelitt", appName: "Hirelitt" });
 *     // a page:
 *     const viewer = await carbon.requireSession();
 */
export function defineCarbonAuth<TViewer = CarbonAccess>(config: CarbonAuthConfig<TViewer>): CarbonAuth<TViewer> {
  const signInPath = config.signInPath ?? "/sign-in";
  const deniedPath = config.deniedPath ?? "/denied";
  const gatekeeperUrl = () => normalizeBaseUrl(config.gatekeeperUrl ?? process.env.GATEKEEPER_URL);

  const getClerkPerson = cache(async (): Promise<ClerkPerson | CarbonDenial> => {
    // Awaited first, even unused: it makes every caller dynamic, so `next build`
    // with no keys never prerenders the unconfigured answer.
    await headers();
    if (!isClerkConfigured()) return { reason: "unconfigured" };
    const { userId } = await auth();
    if (!userId) return { reason: "signed-out" };
    try {
      return clerkPersonFrom(await currentUser());
    } catch {
      // A valid session whose user record Clerk could not serve is not "signed
      // out": sign-in cannot start over a live session, so it would loop.
      return { reason: "unavailable", email: null };
    }
  });

  const getMe = cache(async (): Promise<GatekeeperResult<GatekeeperMe>> => {
    const person = await getClerkPerson();
    if (isDenial(person)) return { kind: "unavailable", error: new Error("Nobody signed in"), timedOut: false };
    if (config.resolveMe) return config.resolveMe(person);
    return createGatekeeperClient({
      baseUrl: gatekeeperUrl(),
      app: config.app,
      getToken: async () => (await auth()).getToken(),
    }).me();
  });

  const getSession = cache(async (): Promise<TViewer | CarbonDenial> => {
    const person = await getClerkPerson();
    if (isDenial(person)) return person;
    const gatekeeper = async (options?: { roles?: readonly string[] }) =>
      decideAccess(await getMe(), { email: person.email, roles: options?.roles }, Boolean(config.resolveMe || gatekeeperUrl()));
    const authorize = config.authorize ?? ((ctx: AuthorizeContext) => ctx.gatekeeper() as Promise<TViewer | CarbonDenial>);
    return authorize({ person, me: getMe, gatekeeper });
  });

  async function refusalFor(
    viewer: TViewer | CarbonDenial,
    check?: (viewer: TViewer) => boolean | CarbonDenial,
  ): Promise<CarbonDenial | null> {
    if (isDenial(viewer)) return viewer;
    if (!check) return null;
    const verdict = check(viewer);
    if (verdict === true) return null;
    if (verdict !== false) return verdict;
    const person = await getClerkPerson();
    return { reason: "no-role", email: isDenial(person) ? "" : person.email };
  }

  async function requireSession(check?: (viewer: TViewer) => boolean | CarbonDenial): Promise<TViewer> {
    const viewer = await getSession();
    const denial = await refusalFor(viewer, check);
    if (!denial) return viewer as TViewer;
    if (denial.reason === "signed-out" || denial.reason === "unconfigured") {
      const here = (await headers()).get(PATHNAME_HEADER);
      redirect(signInUrl(signInPath, here));
    }
    redirect(`${deniedPath}?reason=${encodeURIComponent(denial.reason === "app" ? denial.code : denial.reason)}`);
  }

  async function assertSession(check?: (viewer: TViewer) => boolean | CarbonDenial): Promise<TViewer> {
    const viewer = await getSession();
    const denial = await refusalFor(viewer, check);
    if (denial) throw new CarbonAuthError(denial);
    return viewer as TViewer;
  }

  const getChrome = cache(async (): Promise<CarbonChrome | null> => {
    try {
      const viewer = await getSession();
      if (isDenial(viewer)) return null;
      const person = await getClerkPerson();
      if (isDenial(person)) return null;
      const me = await getMe().catch(() => null);
      return chromeFrom({
        app: { key: config.app, name: config.appName },
        person,
        me,
        gatekeeperUrl: gatekeeperUrl(),
      });
    } catch {
      return null;
    }
  });

  return {
    getSession,
    requireSession,
    assertSession,
    getChrome,
    getClerkPerson,
    app: config.app,
    appName: config.appName,
  };
}
