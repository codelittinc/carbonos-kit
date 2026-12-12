import type { GatekeeperApp } from "./gatekeeper";

/**
 * The header's app launcher, from the `apps` of the person's `/api/me` answer,
 * in the design system's `AppLauncherSection` shape. Every app builds it the
 * same way, so the launcher reads the same everywhere.
 */
export interface LauncherApp {
  key?: string;
  name: string;
  /** Null for anything but an `https:` URL: shown, not linked. */
  href: string | null;
  current?: boolean;
  iconSrc?: string | null;
}

export interface LauncherSection {
  heading: string;
  apps: LauncherApp[];
}

export const CARBONOS_HEADING = "CarbonOS apps";
export const EXTERNAL_HEADING = "Other tools";

/**
 * Only an `https:` address is a link. A product's URL is whatever an admin
 * typed into Gatekeeper; a launcher that opens `javascript:` or plain `http:`
 * in a new tab is not one anybody asked for.
 */
export function launcherHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * CarbonOS apps, then other tools, each by name. `currentKey` is marked as the
 * app the person is in, and always listed: whoever is reading this is in it,
 * even when Gatekeeper's list leaves it out. Empty sections are dropped.
 */
export function launcherSections(
  apps: readonly GatekeeperApp[],
  current: { key: string; name: string },
): LauncherSection[] {
  const byName = (a: LauncherApp, b: LauncherApp) => a.name.localeCompare(b.name, "en");
  const listed = apps.some((a) => a.key === current.key)
    ? apps
    : [{ key: current.key, name: current.name, url: null, kind: "carbonos" }, ...apps];
  const section = (heading: string, carbonos: boolean): LauncherSection => ({
    heading,
    apps: listed
      .filter((app) => (app.kind === "carbonos") === carbonos)
      .map((app): LauncherApp => ({
        key: app.key,
        name: app.name,
        href: launcherHref(app.url),
        ...(app.key === current.key ? { current: true } : {}),
      }))
      .sort(byName),
  });
  return [section(CARBONOS_HEADING, true), section(EXTERNAL_HEADING, false)].filter((s) => s.apps.length > 0);
}
