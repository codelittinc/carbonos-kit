/**
 * Gatekeeper's `GET /api/me?app=<key>`: who the signed-in person is, whether
 * they hold this app and with which roles, which other apps they hold, and
 * their saved theme. One answer drives the gate, the launcher, the avatar and
 * the theme in every CarbonOS app.
 *
 * Every call carries the person's own Clerk session token; Gatekeeper verifies
 * it and only ever answers about whoever it belongs to. There is no shared key
 * and the caller never names a person.
 *
 * Three outcomes, never a throw:
 *   - `ok`, with the body checked against the contract;
 *   - `refused`, a 4xx, with Gatekeeper's `{ error, code, status }`;
 *   - `unavailable`: no address configured, no token, a timeout, the network,
 *     a 5xx, or a body that is not the contract's shape.
 *
 * No caching across requests: Gatekeeper caches on its side, and a revoke has
 * to land on the person's very next request. Within one request, the adapters
 * share one answer.
 */
declare const GATEKEEPER_TIMEOUT_MS = 1500;
interface GatekeeperApp {
    key: string;
    name: string;
    /** Null when Gatekeeper has no address for it. */
    url: string | null;
    /** `carbonos` or `external`; a string so a new kind is listed, never fatal. */
    kind: string;
}
interface GatekeeperOrganization {
    key: string;
    email: string | null;
}
interface GatekeeperMe {
    person: {
        id: string;
        name: string | null;
        email: string;
        organizations: GatekeeperOrganization[];
    } | null;
    /** Null when no `?app` was asked about. */
    app: {
        key: string;
        status: string;
        roles: string[];
    } | null;
    apps: GatekeeperApp[];
    preferences: {
        theme: "light" | "dark" | null;
    };
}
type GatekeeperResult<T = GatekeeperMe> = {
    kind: "ok";
    data: T;
} | {
    kind: "refused";
    status: number;
    code: string | null;
    error: string | null;
    grantStatus: string | null;
} | {
    kind: "unavailable";
    error: Error;
    timedOut: boolean;
};
declare class GatekeeperUnavailableError extends Error {
    constructor(message: string, options?: {
        cause?: unknown;
    });
}
interface GatekeeperClientOptions {
    /** `GATEKEEPER_URL`. Unset makes every call `unavailable` with nothing sent. */
    baseUrl: string | undefined | null;
    /** This app's access key in Gatekeeper, e.g. `hirelitt`. */
    app: string;
    /** The signed-in person's Clerk session token, fresh for each call. */
    getToken: () => Promise<string | null | undefined>;
    fetch?: typeof fetch;
    timeoutMs?: number;
}
interface GatekeeperClient {
    /** Whether a base URL is set. Unset is configuration, not an outage. */
    readonly configured: boolean;
    me(): Promise<GatekeeperResult<GatekeeperMe>>;
}
declare function normalizeBaseUrl(url: string | undefined | null): string | null;
declare function createGatekeeperClient(options: GatekeeperClientOptions): GatekeeperClient;
/**
 * The contract, checked by hand. `person` and `app` are strict: a gate must
 * not decide on a half-read answer. `apps`, `organizations` and `preferences`
 * fail soft — an entry that is off-contract is dropped, never a reason to
 * refuse somebody.
 */
declare function parseMe(json: unknown): GatekeeperMe | null;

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
type CarbonDenialReason = CarbonDenial["reason"];
/** Whether the denial belongs on the sign-in page rather than the denied page. */
declare function isSignInDenial(denial: CarbonDenial): boolean;
declare function isDenial(value: unknown): value is CarbonDenial;
/** Who Gatekeeper let in, and as what. */
interface CarbonAccess {
    person: NonNullable<GatekeeperMe["person"]>;
    /** This app's role slugs on their grant, sorted. */
    roles: string[];
    me: GatekeeperMe;
}
interface DecideOptions {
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
declare function decideAccess(result: GatekeeperResult<GatekeeperMe>, options: DecideOptions, configured?: boolean): CarbonAccess | CarbonDenial;
interface DenialCopy {
    title: string;
    body: string;
}
/** What the denied page says for each reason. */
declare function denialCopy(denial: CarbonDenial, appName: string): DenialCopy;
/** Denial reasons as they travel in a `?reason=` query string. */
declare function parseDenialReason(raw: string | null | undefined): CarbonDenialReason | null;

/**
 * Who Clerk says is signed in, on a VERIFIED primary address, lowercased.
 *
 * The address comes from Clerk's own user record, never from a header or a
 * claim a client could shape, and only when Clerk says it is verified: anyone
 * can type somebody else's email into a signup form. An unverified primary is
 * refused outright rather than falling back to another address on the account,
 * which would be a way around the check.
 */
interface ClerkPerson {
    userId: string;
    email: string;
    name: string | null;
    imageUrl: string | null;
}
/** The slice of Clerk's `User` this reads; both SDKs' users satisfy it. */
interface ClerkUserLike {
    id: string;
    primaryEmailAddressId: string | null;
    emailAddresses: {
        id: string;
        emailAddress: string;
        verification: {
            status: string;
        } | null;
    }[];
    firstName: string | null;
    lastName: string | null;
    imageUrl?: string | null;
    hasImage?: boolean;
}
declare function clerkPersonFrom(user: ClerkUserLike | null | undefined): ClerkPerson | CarbonDenial;
/** Both Clerk keys present. A checkout or build with none must still boot and explain itself. */
declare function isClerkConfigured(env?: Record<string, string | undefined>): boolean;

export { type CarbonAccess as C, type DecideOptions as D, GATEKEEPER_TIMEOUT_MS as G, type CarbonDenial as a, type CarbonDenialReason as b, type ClerkPerson as c, type ClerkUserLike as d, type DenialCopy as e, type GatekeeperApp as f, type GatekeeperClient as g, type GatekeeperClientOptions as h, type GatekeeperMe as i, type GatekeeperOrganization as j, type GatekeeperResult as k, GatekeeperUnavailableError as l, clerkPersonFrom as m, createGatekeeperClient as n, decideAccess as o, denialCopy as p, isClerkConfigured as q, isDenial as r, isSignInDenial as s, normalizeBaseUrl as t, parseDenialReason as u, parseMe as v };
