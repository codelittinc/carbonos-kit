// src/core/gatekeeper.ts
var GATEKEEPER_TIMEOUT_MS = 1500;
var GatekeeperUnavailableError = class extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "GatekeeperUnavailableError";
  }
};
function normalizeBaseUrl(url) {
  const base = url?.trim().replace(/\/+$/, "");
  return base ? base : null;
}
function createGatekeeperClient(options) {
  const doFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? GATEKEEPER_TIMEOUT_MS;
  const base = normalizeBaseUrl(options.baseUrl);
  async function me() {
    if (!base) return unavailable("GATEKEEPER_URL is not set");
    const path = `/api/me?app=${encodeURIComponent(options.app)}`;
    const signal = AbortSignal.timeout(timeoutMs);
    let token;
    try {
      token = await withinBudget(options.getToken(), signal);
    } catch (error) {
      if (signal.aborted) return unavailable(`No Clerk session token within ${timeoutMs}ms`, error, true);
      return unavailable("Could not get a Clerk session token for Gatekeeper", error);
    }
    if (!token) return unavailable("No Clerk session token to forward to Gatekeeper");
    let response;
    let text;
    try {
      response = await doFetch(`${base}${path}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        cache: "no-store",
        signal
      });
      text = await response.text();
    } catch (error) {
      if (signal.aborted) return unavailable(`Gatekeeper did not answer within ${timeoutMs}ms`, error, true);
      return unavailable("Could not reach Gatekeeper", error);
    }
    if (response.status >= 500) return unavailable(`Gatekeeper answered ${response.status}`);
    let json = null;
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
        grantStatus: str(body.status)
      };
    }
    const parsed = parseMe(json);
    if (!parsed) return unavailable("Gatekeeper's /api/me answer is not the contract's shape");
    return { kind: "ok", data: parsed };
  }
  return { configured: base !== null, me };
}
function parseMe(json) {
  if (!isRecord(json)) return null;
  let person = null;
  if (json.person !== null && json.person !== void 0) {
    const p = json.person;
    if (!isRecord(p) || typeof p.id !== "string" || typeof p.email !== "string") return null;
    if (p.name !== null && p.name !== void 0 && typeof p.name !== "string") return null;
    person = {
      id: p.id,
      name: typeof p.name === "string" ? p.name : null,
      email: p.email,
      organizations: Array.isArray(p.organizations) ? p.organizations.flatMap(
        (o) => isRecord(o) && typeof o.key === "string" ? [{ key: o.key, email: typeof o.email === "string" ? o.email : null }] : []
      ) : []
    };
  }
  let app = null;
  if (json.app !== null && json.app !== void 0) {
    const a = json.app;
    if (!isRecord(a) || typeof a.key !== "string" || typeof a.status !== "string" || !Array.isArray(a.roles) || !a.roles.every((r) => typeof r === "string")) {
      return null;
    }
    app = { key: a.key, status: a.status, roles: [...a.roles] };
  }
  const apps = Array.isArray(json.apps) ? json.apps.flatMap(
    (entry) => isRecord(entry) && typeof entry.key === "string" && typeof entry.name === "string" && (entry.url === null || typeof entry.url === "string") && typeof entry.kind === "string" ? [{ key: entry.key, name: entry.name, url: entry.url, kind: entry.kind }] : []
  ) : [];
  const prefs = isRecord(json.preferences) ? json.preferences : {};
  const theme = prefs.theme === "light" || prefs.theme === "dark" ? prefs.theme : null;
  return { person, app, apps, preferences: { theme } };
}
function isRecord(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function str(v) {
  return typeof v === "string" ? v : null;
}
function withinBudget(promise, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      }
    );
  });
}
function unavailable(message, cause, timedOut = false) {
  return { kind: "unavailable", error: new GatekeeperUnavailableError(message, { cause }), timedOut };
}

// src/core/access.ts
function isSignInDenial(denial) {
  return denial.reason === "signed-out" || denial.reason === "unconfigured";
}
function isDenial(value) {
  return typeof value === "object" && value !== null && "reason" in value;
}
function decideAccess(result, options, configured = true) {
  if (!configured) return { reason: "gatekeeper-unconfigured" };
  if (result.kind === "unavailable") return { reason: "unavailable", email: options.email };
  if (result.kind === "refused") {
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
function denialCopy(denial, appName) {
  switch (denial.reason) {
    case "unconfigured":
      return { title: "Sign-in isn\u2019t set up", body: `${appName} has no sign-in configured in this environment.` };
    case "signed-out":
      return { title: "Sign in to continue", body: `Sign in with your work Google account to use ${appName}.` };
    case "unverified-email":
      return {
        title: "Your email isn\u2019t verified",
        body: `${denial.email ?? "Your account"} has no verified address, so ${appName} can\u2019t tell who you are. Sign in with your work Google account.`
      };
    case "no-access":
      return {
        title: `You don\u2019t have access to ${appName}`,
        body: `${denial.email} isn\u2019t on ${appName}\u2019s access list. Ask your manager or IT to request it in Gatekeeper.`
      };
    case "no-role":
      return {
        title: "You can\u2019t open this page",
        body: `${denial.email} has access to ${appName}, but not with a role that can open this. Ask an admin of ${appName} if you need it.`
      };
    case "gatekeeper-unconfigured":
      return { title: "Access checks aren\u2019t set up", body: `${appName} isn\u2019t connected to Gatekeeper in this environment, so nobody can sign in.` };
    case "unavailable":
      return { title: "We can\u2019t check your access right now", body: "This is usually brief. Try again in a minute." };
    case "app":
      return { title: denial.title ?? `You can\u2019t use ${appName}`, body: denial.message };
  }
}
function parseDenialReason(raw) {
  const reasons = [
    "unconfigured",
    "signed-out",
    "unverified-email",
    "no-access",
    "no-role",
    "gatekeeper-unconfigured",
    "unavailable",
    "app"
  ];
  return reasons.find((r) => r === raw) ?? null;
}

// src/core/launcher.ts
var CARBONOS_HEADING = "CarbonOS apps";
var EXTERNAL_HEADING = "Other tools";
function launcherHref(url) {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
function launcherSections(apps, current) {
  const byName = (a, b) => a.name.localeCompare(b.name, "en");
  const listed = apps.some((a) => a.key === current.key) ? apps : [{ key: current.key, name: current.name, url: null, kind: "carbonos" }, ...apps];
  const section = (heading, carbonos) => ({
    heading,
    apps: listed.filter((app) => app.kind === "carbonos" === carbonos).map((app) => ({
      key: app.key,
      name: app.name,
      href: launcherHref(app.url),
      ...app.key === current.key ? { current: true } : {}
    })).sort(byName)
  });
  return [section(CARBONOS_HEADING, true), section(EXTERNAL_HEADING, false)].filter((s) => s.apps.length > 0);
}

// src/core/chrome.ts
function chromeFrom(options) {
  const ok = options.me?.kind === "ok" ? options.me.data : null;
  return {
    app: options.app,
    person: {
      // The directory's name wins: it is what the company calls them; Clerk
      // holds whatever they typed into a signup form.
      name: ok?.person?.name ?? options.person.name,
      email: options.person.email,
      imageUrl: options.person.imageUrl
    },
    launcher: {
      sections: launcherSections(ok?.apps ?? [], options.app),
      failed: ok === null,
      gatekeeperUrl: options.gatekeeperUrl
    },
    theme: ok?.preferences.theme ?? null
  };
}

export {
  GATEKEEPER_TIMEOUT_MS,
  GatekeeperUnavailableError,
  normalizeBaseUrl,
  createGatekeeperClient,
  parseMe,
  isSignInDenial,
  isDenial,
  decideAccess,
  denialCopy,
  parseDenialReason,
  CARBONOS_HEADING,
  EXTERNAL_HEADING,
  launcherHref,
  launcherSections,
  chromeFrom
};
//# sourceMappingURL=chunk-SMYIIVDJ.js.map