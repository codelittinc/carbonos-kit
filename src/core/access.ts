import type { GatekeeperMe, GatekeeperResult } from "./gatekeeper";

/**
 * Why somebody may not be here. Each reason becomes a different message
 * (`denialCopy`), because "sign in" and "ask for access" are different advice.
 *
 * `signed-out` and `unconfigured` belong on the sign-in page; every other
 * reason is a refusal, shown on the app's denied page.
 */
export type CarbonDenial =
  /** No Clerk keys in this deployment. */
  | { reason: "unconfigured" }
  | { reason: "signed-out" }
  /** Clerk's primary address is not verified: it proves nothing. */
  | { reason: "unverified-email"; email: string | null }
  /** No active grant on this app — never given, revoked, or not in the directory. Never says which. */
  | { reason: "no-access"; email: string }
  /** An active grant without any role this app (or this page) accepts. */
  | { reason: "no-role"; email: string }
  /** GATEKEEPER_URL is unset: nobody gets in. */
  | { reason: "gatekeeper-unconfigured" }
  /** Gatekeeper or Clerk did not answer. Fail closed, and say it is temporary. */
  | { reason: "unavailable"; email: string | null }
  /**
   * An app's own refusal (a disabled local account, a conflict…). `message` is
   * shown as is: keep it safe for the person reading it.
   */
  | { reason: "app"; email: string | null; code: string; title?: string; message: string };

export type CarbonDenialReason = CarbonDenial["reason"];

/** Whether the denial belongs on the sign-in page rather than the denied page. */
export function isSignInDenial(denial: CarbonDenial): boolean {
  return denial.reason === "signed-out" || denial.reason === "unconfigured";
}

export function isDenial(value: unknown): value is CarbonDenial {
  return typeof value === "object" && value !== null && "reason" in value;
}

/** Who Gatekeeper let in, and as what. */
export interface CarbonAccess {
  person: NonNullable<GatekeeperMe["person"]>;
  /** This app's role slugs on their grant, sorted. */
  roles: string[];
  me: GatekeeperMe;
}

export interface DecideOptions {
  /** The verified address they signed in with, for the denial's wording. */
  email: string;
  /**
   * Roles that admit somebody. Omitted or empty: any active grant admits,
   * whatever its roles.
   */
  roles?: readonly string[];
}

/**
 * The one rule every app shares: an `ok` answer whose app status is `active`,
 * for a person Gatekeeper knows, holding one of `roles` when given. Anything
 * else is refused, and an outage is refused as `unavailable`, never let in.
 */
export function decideAccess(
  result: GatekeeperResult<GatekeeperMe>,
  options: DecideOptions,
  configured = true,
): CarbonAccess | CarbonDenial {
  if (!configured) return { reason: "gatekeeper-unconfigured" };
  if (result.kind === "unavailable") return { reason: "unavailable", email: options.email };
  if (result.kind === "refused") {
    // 401/403 mean Gatekeeper does not accept this person or token for this app.
    return { reason: "no-access", email: options.email };
  }
  const me = result.data;
  if (!me.person || !me.app || me.app.status !== "active") return { reason: "no-access", email: options.email };
  const wanted = options.roles ?? [];
  if (wanted.length > 0 && !me.app.roles.some((r) => wanted.includes(r))) {
    return { reason: "no-role", email: options.email };
  }
  return { person: me.person, roles: [...me.app.roles].sort(), me };
}

export interface DenialCopy {
  title: string;
  body: string;
}

/** What the denied page says for each reason. */
export function denialCopy(denial: CarbonDenial, appName: string): DenialCopy {
  switch (denial.reason) {
    case "unconfigured":
      return { title: "Sign-in isn’t set up", body: `${appName} has no sign-in configured in this environment.` };
    case "signed-out":
      return { title: "Sign in to continue", body: `Sign in with your work Google account to use ${appName}.` };
    case "unverified-email":
      return {
        title: "Your email isn’t verified",
        body: `${denial.email ?? "Your account"} has no verified address, so ${appName} can’t tell who you are. Sign in with your work Google account.`,
      };
    case "no-access":
      return {
        title: `You don’t have access to ${appName}`,
        body: `${denial.email} isn’t on ${appName}’s access list. Ask your manager or IT to request it in Gatekeeper.`,
      };
    case "no-role":
      return {
        title: "You can’t open this page",
        body: `${denial.email} has access to ${appName}, but not with a role that can open this. Ask an admin of ${appName} if you need it.`,
      };
    case "gatekeeper-unconfigured":
      return { title: "Access checks aren’t set up", body: `${appName} isn’t connected to Gatekeeper in this environment, so nobody can sign in.` };
    case "unavailable":
      return { title: "We can’t check your access right now", body: "This is usually brief. Try again in a minute." };
    case "app":
      return { title: denial.title ?? `You can’t use ${appName}`, body: denial.message };
  }
}

/** Denial reasons as they travel in a `?reason=` query string. */
export function parseDenialReason(raw: string | null | undefined): CarbonDenialReason | null {
  const reasons: CarbonDenialReason[] = [
    "unconfigured",
    "signed-out",
    "unverified-email",
    "no-access",
    "no-role",
    "gatekeeper-unconfigured",
    "unavailable",
    "app",
  ];
  return reasons.find((r) => r === raw) ?? null;
}
