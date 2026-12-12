import { ReactElement, ReactNode } from 'react';
import { Theme } from '@codelittinc/carbon-design-system';

/**
 * Why somebody may not be here. Each reason becomes a different message
 * (`denialCopy`), because "sign in" and "ask for access" are different advice.
 *
 * `signed-out` and `unconfigured` belong on the sign-in page; every other
 * reason is a refusal, shown on the app's denied page.
 */
type CarbonDenial = 
/** No Clerk keys in this deployment. */
{
    reason: "unconfigured";
} | {
    reason: "signed-out";
}
/** Clerk's primary address is not verified: it proves nothing. */
 | {
    reason: "unverified-email";
    email: string | null;
}
/** No active grant on this app — never given, revoked, or not in the directory. Never says which. */
 | {
    reason: "no-access";
    email: string;
}
/** An active grant without any role this app (or this page) accepts. */
 | {
    reason: "no-role";
    email: string;
}
/** GATEKEEPER_URL is unset: nobody gets in. */
 | {
    reason: "gatekeeper-unconfigured";
}
/** Gatekeeper or Clerk did not answer. Fail closed, and say it is temporary. */
 | {
    reason: "unavailable";
    email: string | null;
}
/**
 * An app's own refusal (a disabled local account, a conflict…). `message` is
 * shown as is: keep it safe for the person reading it.
 */
 | {
    reason: "app";
    email: string | null;
    code: string;
    title?: string;
    message: string;
};

/**
 * The header's app launcher, from the `apps` of the person's `/api/me` answer,
 * in the design system's `AppLauncherSection` shape. Every app builds it the
 * same way, so the launcher reads the same everywhere.
 */
interface LauncherApp {
    key?: string;
    name: string;
    /** Null for anything but an `https:` URL: shown, not linked. */
    href: string | null;
    current?: boolean;
    iconSrc?: string | null;
}
interface LauncherSection {
    heading: string;
    apps: LauncherApp[];
}

/**
 * Everything the shared header draws, as plain data so it crosses from a
 * server to the client unchanged: who is signed in (the avatar), the apps they
 * hold (the launcher), and their saved theme.
 *
 * It is CHROME, never a gate: a page that renders it still checks access on
 * its own first line. And it fails soft — an unreadable Gatekeeper answer
 * draws the launcher with a notice, never takes the page down.
 */
interface CarbonChrome {
    app: {
        key: string;
        name: string;
    };
    person: {
        name: string | null;
        email: string;
        imageUrl: string | null;
    };
    launcher: {
        sections: LauncherSection[];
        /** The list could not load: the launcher says so rather than claiming they hold nothing. */
        failed: boolean;
        /** Where the launcher fetches logos with the person's token; null draws initials. */
        gatekeeperUrl: string | null;
    };
    /** Their saved theme for this app in Gatekeeper; null follows the device. */
    theme: "light" | "dark" | null;
}

/**
 * The shared CarbonOS chrome, for any React app (Next or a Vite SPA): the app
 * launcher, the account menu (avatar, theme, sign out), the denied screen and
 * the providers. Presentation is the design system's; this wires it to the
 * `CarbonChrome` data and to whatever ends the session.
 *
 * Framework-free on purpose: no Next and no Clerk imports. The Next adapter
 * (`/next/client`) passes Clerk's `getToken` and `signOut` in; an SPA passes
 * its own.
 */

interface CarbonProvidersProps {
    children: ReactNode;
    /**
     * The person's saved theme from Gatekeeper. Applied once on mount when it
     * differs from the device's, so a choice made in one app follows them to the
     * next. Null leaves the device's choice alone.
     */
    theme?: "light" | "dark" | null;
    /** Called when they switch theme, to save it back (e.g. `PUT /api/me/preferences`). */
    onThemeChange?: (theme: Theme) => void;
}
/** Theme, toasts and tooltips: the context every DS screen expects. */
declare function CarbonProviders({ children, theme, onThemeChange }: CarbonProvidersProps): ReactElement;
interface CarbonAppLauncherProps {
    chrome: CarbonChrome;
    /**
     * The person's session token, so the launcher fetches app logos from
     * Gatekeeper. Omitted (an SPA with no Clerk in the browser): initials.
     */
    getToken?: () => Promise<string | null | undefined>;
    className?: string;
}
declare function CarbonAppLauncher({ chrome, getToken, className }: CarbonAppLauncherProps): ReactElement;
interface CarbonAccountMenuProps {
    chrome: CarbonChrome;
    /** Ends the session. The menu shows "Signing out…" until it settles. */
    onSignOut: () => void | Promise<void>;
    /** The account page, as your router's empty link: `<Link href="/profile" />`. */
    link?: ReactElement;
    active?: boolean;
    showName?: boolean;
    /** App-specific rows, drawn above the theme item. */
    children?: ReactNode;
}
declare function CarbonAccountMenu({ chrome, onSignOut, link, active, showName, children, }: CarbonAccountMenuProps): ReactElement;
interface CarbonHeaderActionsProps extends Omit<CarbonAccountMenuProps, "children"> {
    getToken?: () => Promise<string | null | undefined>;
    /** App-specific rows in the account menu. */
    accountItems?: ReactNode;
    /** Anything to draw before the launcher (a bell, an inbox). */
    before?: ReactNode;
}
/** The right-hand corner every CarbonOS header ends with: [before] · launcher · avatar. */
declare function CarbonHeaderActions({ before, accountItems, getToken, ...menu }: CarbonHeaderActionsProps): ReactElement;
interface CarbonHeaderProps extends CarbonHeaderActionsProps {
    /** The brand, as your router's empty link to the home page: `<Link href="/" />`. */
    brandLink?: ReactElement;
    /** The app's navigation, between the brand and the actions. */
    nav?: ReactNode;
}
/**
 * The standard top bar: product mark, the app's nav, and the shared actions.
 * Apps with a sidebar keep their own layout and use `CarbonHeaderActions`.
 */
declare function CarbonHeader({ brandLink, nav, ...actions }: CarbonHeaderProps): ReactElement;
interface CarbonDeniedProps {
    appName: string;
    denial: CarbonDenial;
    /** Where "Sign in" and "Use another account" go. Defaults to `/sign-in` and `/sign-out`. */
    signInHref?: string;
    signOutHref?: string;
    /** An app-specific way forward, e.g. a link to the pages that are theirs. */
    action?: ReactNode;
}
/**
 * The "you can't be here" screen. Each reason has its own wording: "you aren't
 * signed in" and "nobody gave you access" have different fixes, and one 403
 * sends people to the wrong person for help.
 */
declare function CarbonDenied({ appName, denial, signInHref, signOutHref, action, }: CarbonDeniedProps): ReactElement;
type CarbonChromeState = {
    status: "loading";
} | {
    status: "ready";
    chrome: CarbonChrome;
} | {
    status: "refused";
    title: string;
    error: string;
    code: string;
};
/**
 * For a SPA: loads the header's data from its server's `chromeRoute()`.
 * Signed out, it sends the browser to the sign-in URL the server named; any
 * other refusal is returned for the app to show (`CarbonDenied`).
 */
declare function useCarbonChrome(url?: string): CarbonChromeState;

export { CarbonAccountMenu, type CarbonAccountMenuProps, CarbonAppLauncher, type CarbonAppLauncherProps, type CarbonChrome, type CarbonChromeState, type CarbonDenial, CarbonDenied, type CarbonDeniedProps, CarbonHeader, CarbonHeaderActions, type CarbonHeaderActionsProps, type CarbonHeaderProps, CarbonProviders, type CarbonProvidersProps, useCarbonChrome };
