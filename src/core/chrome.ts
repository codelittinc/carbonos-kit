import type { GatekeeperMe, GatekeeperResult } from "./gatekeeper";
import { launcherSections, type LauncherSection } from "./launcher";

/**
 * Everything the shared header draws, as plain data so it crosses from a
 * server to the client unchanged: who is signed in (the avatar), the apps they
 * hold (the launcher), and their saved theme.
 *
 * It is CHROME, never a gate: a page that renders it still checks access on
 * its own first line. And it fails soft — an unreadable Gatekeeper answer
 * draws the launcher with a notice, never takes the page down.
 */
export interface CarbonChrome {
  app: { key: string; name: string };
  person: { name: string | null; email: string; imageUrl: string | null };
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

export function chromeFrom(options: {
  app: { key: string; name: string };
  person: { name: string | null; email: string; imageUrl: string | null };
  me: GatekeeperResult<GatekeeperMe> | null;
  gatekeeperUrl: string | null;
}): CarbonChrome {
  const ok = options.me?.kind === "ok" ? options.me.data : null;
  return {
    app: options.app,
    person: {
      // The directory's name wins: it is what the company calls them; Clerk
      // holds whatever they typed into a signup form.
      name: ok?.person?.name ?? options.person.name,
      email: options.person.email,
      imageUrl: options.person.imageUrl,
    },
    launcher: {
      sections: launcherSections(ok?.apps ?? [], options.app),
      failed: ok === null,
      gatekeeperUrl: options.gatekeeperUrl,
    },
    theme: ok?.preferences.theme ?? null,
  };
}
