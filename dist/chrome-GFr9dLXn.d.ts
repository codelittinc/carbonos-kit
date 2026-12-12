import { f as GatekeeperApp, k as GatekeeperResult, i as GatekeeperMe } from './identity-DRvjWVaR.js';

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
declare const CARBONOS_HEADING = "CarbonOS apps";
declare const EXTERNAL_HEADING = "Other tools";
/**
 * Only an `https:` address is a link. A product's URL is whatever an admin
 * typed into Gatekeeper; a launcher that opens `javascript:` or plain `http:`
 * in a new tab is not one anybody asked for.
 */
declare function launcherHref(url: string | null | undefined): string | null;
/**
 * CarbonOS apps, then other tools, each by name. `currentKey` is marked as the
 * app the person is in, and always listed: whoever is reading this is in it,
 * even when Gatekeeper's list leaves it out. Empty sections are dropped.
 */
declare function launcherSections(apps: readonly GatekeeperApp[], current: {
    key: string;
    name: string;
}): LauncherSection[];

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
declare function chromeFrom(options: {
    app: {
        key: string;
        name: string;
    };
    person: {
        name: string | null;
        email: string;
        imageUrl: string | null;
    };
    me: GatekeeperResult<GatekeeperMe> | null;
    gatekeeperUrl: string | null;
}): CarbonChrome;

export { CARBONOS_HEADING as C, EXTERNAL_HEADING as E, chromeFrom as c, launcherSections as d, launcherHref as l };
export type { LauncherApp as L, CarbonChrome as a, LauncherSection as b };
