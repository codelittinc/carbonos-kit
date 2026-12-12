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
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import {
  AccountMenu,
  AccountMenuItem,
  AccountMenuSeparator,
  AccountMenuThemeItem,
  AppLauncher,
  Button,
  EmptyState,
  ProductMark,
  ThemeProvider,
  ToastProvider,
  TooltipProvider,
  useTheme,
  type Theme,
} from "@codelittinc/carbon-design-system";
import { denialCopy, type CarbonChrome, type CarbonDenial } from "../core";

export type { CarbonChrome, CarbonDenial } from "../core";

export interface CarbonProvidersProps {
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
export function CarbonProviders({ children, theme = null, onThemeChange }: CarbonProvidersProps): ReactElement {
  return (
    <ThemeProvider onThemeChange={onThemeChange}>
      <SavedTheme theme={theme} />
      <ToastProvider>
        <TooltipProvider>{children}</TooltipProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

function SavedTheme({ theme }: { theme: "light" | "dark" | null }) {
  const { theme: current, setTheme } = useTheme();
  const [applied, setApplied] = useState(false);
  useEffect(() => {
    if (applied || !theme) return;
    setApplied(true);
    if (theme !== current) setTheme(theme);
  }, [applied, current, setTheme, theme]);
  return null;
}

export interface CarbonAppLauncherProps {
  chrome: CarbonChrome;
  /**
   * The person's session token, so the launcher fetches app logos from
   * Gatekeeper. Omitted (an SPA with no Clerk in the browser): initials.
   */
  getToken?: () => Promise<string | null | undefined>;
  className?: string;
}

export function CarbonAppLauncher({ chrome, getToken, className }: CarbonAppLauncherProps): ReactElement {
  const { sections, failed, gatekeeperUrl } = chrome.launcher;
  return (
    <AppLauncher
      sections={sections}
      className={className}
      logos={gatekeeperUrl && getToken ? { baseUrl: gatekeeperUrl, getToken } : undefined}
      notice={failed ? "Your other apps couldn’t load. Try again in a minute." : undefined}
    />
  );
}

export interface CarbonAccountMenuProps {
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

export function CarbonAccountMenu({
  chrome,
  onSignOut,
  link,
  active,
  showName,
  children,
}: CarbonAccountMenuProps): ReactElement {
  const [pending, setPending] = useState(false);
  async function signOut() {
    if (pending) return;
    setPending(true);
    try {
      await onSignOut();
    } catch {
      setPending(false);
    }
  }
  return (
    <AccountMenu
      name={chrome.person.name}
      email={chrome.person.email}
      src={chrome.person.imageUrl}
      link={link}
      active={active}
      showName={showName}
    >
      {children}
      {children ? <AccountMenuSeparator /> : null}
      <AccountMenuThemeItem />
      <AccountMenuSeparator />
      <AccountMenuItem onClick={signOut} disabled={pending}>
        {pending ? "Signing out…" : "Sign out"}
      </AccountMenuItem>
    </AccountMenu>
  );
}

export interface CarbonHeaderActionsProps extends Omit<CarbonAccountMenuProps, "children"> {
  getToken?: () => Promise<string | null | undefined>;
  /** App-specific rows in the account menu. */
  accountItems?: ReactNode;
  /** Anything to draw before the launcher (a bell, an inbox). */
  before?: ReactNode;
}

/** The right-hand corner every CarbonOS header ends with: [before] · launcher · avatar. */
export function CarbonHeaderActions({ before, accountItems, getToken, ...menu }: CarbonHeaderActionsProps): ReactElement {
  return (
    <div className="flex items-center gap-2">
      {before}
      <CarbonAppLauncher chrome={menu.chrome} getToken={getToken} />
      <CarbonAccountMenu {...menu}>{accountItems}</CarbonAccountMenu>
    </div>
  );
}

export interface CarbonHeaderProps extends CarbonHeaderActionsProps {
  /** The brand, as your router's empty link to the home page: `<Link href="/" />`. */
  brandLink?: ReactElement;
  /** The app's navigation, between the brand and the actions. */
  nav?: ReactNode;
}

/**
 * The standard top bar: product mark, the app's nav, and the shared actions.
 * Apps with a sidebar keep their own layout and use `CarbonHeaderActions`.
 */
export function CarbonHeader({ brandLink, nav, ...actions }: CarbonHeaderProps): ReactElement {
  const mark = <ProductMark name={actions.chrome.app.name} />;
  return (
    <header className="border-b border-border bg-surface">
      <div className="flex w-full items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <div className="flex shrink-0 items-center">{brandLink ? withChild(brandLink, mark) : mark}</div>
        <div className="flex min-w-0 flex-1 items-center">{nav}</div>
        <CarbonHeaderActions {...actions} />
      </div>
    </header>
  );
}

function withChild(link: ReactElement, child: ReactNode): ReactElement {
  const { type: Tag, props } = link as ReactElement<Record<string, unknown>>;
  return <Tag {...props}>{child}</Tag>;
}

export interface CarbonDeniedProps {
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
export function CarbonDenied({
  appName,
  denial,
  signInHref = "/sign-in",
  signOutHref = "/sign-out",
  action,
}: CarbonDeniedProps): ReactElement {
  const { title, body } = denialCopy(denial, appName);
  const fallback =
    denial.reason === "signed-out" ? (
      <Button asChild>
        <a href={signInHref}>Sign in</a>
      </Button>
    ) : denial.reason === "unavailable" ? (
      <Button asChild>
        <a href="">Try again</a>
      </Button>
    ) : denial.reason === "unconfigured" || denial.reason === "gatekeeper-unconfigured" ? null : (
      <Button asChild variant="outline">
        <a href={signOutHref}>Use another account</a>
      </Button>
    );
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-8 bg-bg px-6">
      <ProductMark name={appName} />
      <EmptyState title={title} description={body} action={action ?? fallback} />
    </main>
  );
}

export type CarbonChromeState =
  | { status: "loading" }
  | { status: "ready"; chrome: CarbonChrome }
  | { status: "refused"; title: string; error: string; code: string };

/**
 * For a SPA: loads the header's data from its server's `chromeRoute()`.
 * Signed out, it sends the browser to the sign-in URL the server named; any
 * other refusal is returned for the app to show (`CarbonDenied`).
 */
export function useCarbonChrome(url = "/api/carbon/chrome"): CarbonChromeState {
  const [state, setState] = useState<CarbonChromeState>({ status: "loading" });
  useEffect(() => {
    let live = true;
    fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (!live) return;
        if (res.ok && body) return setState({ status: "ready", chrome: body as unknown as CarbonChrome });
        if (res.status === 401 && typeof body?.signInUrl === "string") {
          window.location.assign(body.signInUrl);
          return;
        }
        setState({
          status: "refused",
          title: typeof body?.title === "string" ? body.title : "Something went wrong",
          error: typeof body?.error === "string" ? body.error : "Try again in a minute.",
          code: typeof body?.code === "string" ? body.code : "unavailable",
        });
      })
      .catch(() => {
        if (live) setState({ status: "refused", title: "We can’t reach the server", error: "Check your connection and try again.", code: "unavailable" });
      });
    return () => {
      live = false;
    };
  }, [url]);
  return state;
}
