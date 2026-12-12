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

export const GATEKEEPER_TIMEOUT_MS = 1500;

export interface GatekeeperApp {
  key: string;
  name: string;
  /** Null when Gatekeeper has no address for it. */
  url: string | null;
  /** `carbonos` or `external`; a string so a new kind is listed, never fatal. */
  kind: string;
}

export interface GatekeeperOrganization {
  key: string;
  email: string | null;
}

export interface GatekeeperMe {
  person: {
    id: string;
    name: string | null;
    email: string;
    organizations: GatekeeperOrganization[];
  } | null;
  /** Null when no `?app` was asked about. */
  app: { key: string; status: string; roles: string[] } | null;
  apps: GatekeeperApp[];
  preferences: { theme: "light" | "dark" | null };
}

export type GatekeeperResult<T = GatekeeperMe> =
  | { kind: "ok"; data: T }
  | {
      kind: "refused";
      status: number;
      code: string | null;
      error: string | null;
      grantStatus: string | null;
    }
  | { kind: "unavailable"; error: Error; timedOut: boolean };

export class GatekeeperUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GatekeeperUnavailableError";
  }
}

export interface GatekeeperClientOptions {
  /** `GATEKEEPER_URL`. Unset makes every call `unavailable` with nothing sent. */
  baseUrl: string | undefined | null;
  /** This app's access key in Gatekeeper, e.g. `hirelitt`. */
  app: string;
  /** The signed-in person's Clerk session token, fresh for each call. */
  getToken: () => Promise<string | null | undefined>;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface GatekeeperClient {
  /** Whether a base URL is set. Unset is configuration, not an outage. */
  readonly configured: boolean;
  me(): Promise<GatekeeperResult<GatekeeperMe>>;
}

export function normalizeBaseUrl(url: string | undefined | null): string | null {
  const base = url?.trim().replace(/\/+$/, "");
  return base ? base : null;
}

export function createGatekeeperClient(options: GatekeeperClientOptions): GatekeeperClient {
  const doFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? GATEKEEPER_TIMEOUT_MS;
  const base = normalizeBaseUrl(options.baseUrl);

  async function me(): Promise<GatekeeperResult<GatekeeperMe>> {
    if (!base) return unavailable("GATEKEEPER_URL is not set");
    const path = `/api/me?app=${encodeURIComponent(options.app)}`;
    const signal = AbortSignal.timeout(timeoutMs);

    let token: string | null | undefined;
    try {
      token = await withinBudget(options.getToken(), signal);
    } catch (error) {
      if (signal.aborted) return unavailable(`No Clerk session token within ${timeoutMs}ms`, error, true);
      return unavailable("Could not get a Clerk session token for Gatekeeper", error);
    }
    if (!token) return unavailable("No Clerk session token to forward to Gatekeeper");

    let response: Response;
    let text: string;
    try {
      response = await doFetch(`${base}${path}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        cache: "no-store",
        signal,
      });
      text = await response.text();
    } catch (error) {
      if (signal.aborted) return unavailable(`Gatekeeper did not answer within ${timeoutMs}ms`, error, true);
      return unavailable("Could not reach Gatekeeper", error);
    }

    if (response.status >= 500) return unavailable(`Gatekeeper answered ${response.status}`);

    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (error) {
      if (response.ok) return unavailable("Gatekeeper sent malformed JSON", error);
    }

    if (!response.ok) {
      const body = isRecord(json) ? json : {};
      return {
        kind: "refused",
        status: response.status,
        code: str(body.code),
        error: str(body.error),
        grantStatus: str(body.status),
      };
    }

    const parsed = parseMe(json);
    if (!parsed) return unavailable("Gatekeeper's /api/me answer is not the contract's shape");
    return { kind: "ok", data: parsed };
  }

  return { configured: base !== null, me };
}

/**
 * The contract, checked by hand. `person` and `app` are strict: a gate must
 * not decide on a half-read answer. `apps`, `organizations` and `preferences`
 * fail soft — an entry that is off-contract is dropped, never a reason to
 * refuse somebody.
 */
export function parseMe(json: unknown): GatekeeperMe | null {
  if (!isRecord(json)) return null;

  let person: GatekeeperMe["person"] = null;
  if (json.person !== null && json.person !== undefined) {
    const p = json.person;
    if (!isRecord(p) || typeof p.id !== "string" || typeof p.email !== "string") return null;
    if (p.name !== null && p.name !== undefined && typeof p.name !== "string") return null;
    person = {
      id: p.id,
      name: typeof p.name === "string" ? p.name : null,
      email: p.email,
      organizations: Array.isArray(p.organizations)
        ? p.organizations.flatMap((o) =>
            isRecord(o) && typeof o.key === "string"
              ? [{ key: o.key, email: typeof o.email === "string" ? o.email : null }]
              : [],
          )
        : [],
    };
  }

  let app: GatekeeperMe["app"] = null;
  if (json.app !== null && json.app !== undefined) {
    const a = json.app;
    if (
      !isRecord(a) ||
      typeof a.key !== "string" ||
      typeof a.status !== "string" ||
      !Array.isArray(a.roles) ||
      !a.roles.every((r) => typeof r === "string")
    ) {
      return null;
    }
    app = { key: a.key, status: a.status, roles: [...(a.roles as string[])] };
  }

  const apps: GatekeeperApp[] = Array.isArray(json.apps)
    ? json.apps.flatMap((entry) =>
        isRecord(entry) &&
        typeof entry.key === "string" &&
        typeof entry.name === "string" &&
        (entry.url === null || typeof entry.url === "string") &&
        typeof entry.kind === "string"
          ? [{ key: entry.key, name: entry.name, url: entry.url as string | null, kind: entry.kind }]
          : [],
      )
    : [];

  const prefs = isRecord(json.preferences) ? json.preferences : {};
  const theme = prefs.theme === "light" || prefs.theme === "dark" ? prefs.theme : null;

  return { person, app, apps, preferences: { theme } };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function withinBudget<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

function unavailable(message: string, cause?: unknown, timedOut = false): GatekeeperResult<never> {
  return { kind: "unavailable", error: new GatekeeperUnavailableError(message, { cause }), timedOut };
}
