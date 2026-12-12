import { c as ClerkPerson, k as GatekeeperResult, i as GatekeeperMe, C as CarbonAccess, a as CarbonDenial } from './identity-CwDjaTNN.js';
import { a as CarbonChrome } from './chrome-BnNFHp4O.js';
import { ReactNode, ReactElement } from 'react';

interface CarbonAppProps {
    children: ReactNode;
    /**
     * The person's saved theme (`chrome.theme`): applied on mount when the
     * device has a different one. Null leaves the device's choice.
     */
    theme?: "light" | "dark" | null;
    /** With nothing saved on the device. Default dark, the design system's default. */
    defaultTheme?: "light" | "dark";
    lang?: string;
    className?: string;
    bodyClassName?: string;
    /** More `<head>` content: fonts, analytics snippets. */
    head?: ReactNode;
    signInPath?: string;
    /** Leave Clerk out of this tree (a page that must never load it). Default: whenever keys are set. */
    clerk?: boolean;
}
/**
 * The document every CarbonOS Next app renders from its root layout:
 * `<html>` with the saved theme applied before first paint, Clerk, and the
 * design system's providers. The header is not drawn here: a layout puts
 * `CarbonHeader` (or its own shell with `CarbonHeaderActions`) inside, from
 * `carbon.getChrome()`.
 *
 * No theme class is rendered on the server, and hydration warnings are
 * suppressed on `<html>` alone: the script sets `light` or `dark` before
 * React hydrates, so the class it finds legitimately differs from the server's.
 */
declare function CarbonApp({ children, theme, defaultTheme, lang, className, bodyClassName, head, signInPath, clerk, }: CarbonAppProps): ReactElement;

interface AuthorizeContext {
    /** Clerk's signed-in person, on a verified primary address. */
    person: ClerkPerson;
    /** This request's Gatekeeper answer: asked at most once, shared with the chrome. */
    me: () => Promise<GatekeeperResult<GatekeeperMe>>;
    /** `decideAccess` on that answer: the shared "holds this app" rule. */
    gatekeeper: (options?: {
        roles?: readonly string[];
    }) => Promise<CarbonAccess | CarbonDenial>;
}
interface CarbonAuthConfig<TViewer> {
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
interface CarbonAuth<TViewer> {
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
declare class CarbonAuthError extends Error {
    readonly denial: CarbonDenial;
    constructor(denial: CarbonDenial);
}
/**
 * The app's auth, defined once in `lib/auth.ts`:
 *
 *     export const carbon = defineCarbonAuth({ app: "hirelitt", appName: "Hirelitt" });
 *     // a page:
 *     const viewer = await carbon.requireSession();
 */
declare function defineCarbonAuth<TViewer = CarbonAccess>(config: CarbonAuthConfig<TViewer>): CarbonAuth<TViewer>;

export { type AuthorizeContext, CarbonApp, type CarbonAppProps, type CarbonAuth, type CarbonAuthConfig, CarbonAuthError, defineCarbonAuth };
