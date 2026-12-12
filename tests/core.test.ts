import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chromeFrom,
  clerkPersonFrom,
  createGatekeeperClient,
  decideAccess,
  denialCopy,
  launcherHref,
  launcherSections,
  matchesPath,
  parseMe,
  safeCallbackPath,
  signInUrl,
  type GatekeeperResult,
} from "../src/core";

const ME = {
  person: { id: "p1", name: "Ada Lovelace", email: "ada@carboncrei.com", organizations: [{ key: "carbon", email: "ada@carboncrei.com" }] },
  app: { key: "atlas", status: "active", roles: ["standard", "admin"] },
  apps: [
    { key: "atlas", name: "Atlas", url: "https://atlas.example", kind: "carbonos" },
    { key: "slack", name: "Slack", url: "https://slack.com", kind: "external" },
    { key: "gatekeeper", name: "Gatekeeper", url: "javascript:alert(1)", kind: "carbonos" },
  ],
  preferences: { theme: "light", organization: null },
};

function fakeFetch(status: number, body: unknown, seen: { url?: string; auth?: string } = {}): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    seen.url = url;
    seen.auth = (init.headers as Record<string, string>).Authorization;
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

test("the client forwards the person's token and asks about this app", async () => {
  const seen: { url?: string; auth?: string } = {};
  const client = createGatekeeperClient({
    baseUrl: "https://gk.example/",
    app: "atlas",
    getToken: async () => "tok",
    fetch: fakeFetch(200, ME, seen),
  });
  const result = await client.me();
  assert.equal(result.kind, "ok");
  assert.equal(seen.url, "https://gk.example/api/me?app=atlas");
  assert.equal(seen.auth, "Bearer tok");
});

test("no base URL, no token, a 5xx and an off-contract body are all unavailable, never a throw", async () => {
  const base = { app: "atlas", getToken: async () => "tok" };
  assert.equal((await createGatekeeperClient({ ...base, baseUrl: "", fetch: fakeFetch(200, ME) }).me()).kind, "unavailable");
  assert.equal(
    (await createGatekeeperClient({ ...base, baseUrl: "https://gk", getToken: async () => null, fetch: fakeFetch(200, ME) }).me()).kind,
    "unavailable",
  );
  assert.equal((await createGatekeeperClient({ ...base, baseUrl: "https://gk", fetch: fakeFetch(502, "") }).me()).kind, "unavailable");
  assert.equal((await createGatekeeperClient({ ...base, baseUrl: "https://gk", fetch: fakeFetch(200, { person: 3 }) }).me()).kind, "unavailable");
  assert.equal((await createGatekeeperClient({ ...base, baseUrl: "https://gk", fetch: fakeFetch(200, "{not json") }).me()).kind, "unavailable");
});

test("a 4xx is refused, with Gatekeeper's code", async () => {
  const result = await createGatekeeperClient({
    baseUrl: "https://gk",
    app: "atlas",
    getToken: async () => "tok",
    fetch: fakeFetch(401, { error: "Not signed in.", code: "not_signed_in" }),
  }).me();
  assert.deepEqual(result.kind === "refused" && [result.status, result.code], [401, "not_signed_in"]);
});

test("parseMe drops off-contract apps and themes instead of failing", () => {
  const parsed = parseMe({ ...ME, apps: [...ME.apps, { key: 1 }], preferences: { theme: "purple" } });
  assert.equal(parsed?.apps.length, 3);
  assert.equal(parsed?.preferences.theme, null);
});

const ok = (data = ME): GatekeeperResult => ({ kind: "ok", data: parseMe(data)! });

test("decideAccess admits an active grant, sorted roles", () => {
  const access = decideAccess(ok(), { email: "ada@carboncrei.com" });
  assert.ok(!("reason" in access));
  assert.deepEqual(access.roles, ["admin", "standard"]);
});

test("decideAccess refuses everything that is not an active grant with a wanted role", () => {
  const email = "ada@carboncrei.com";
  assert.equal((decideAccess(ok({ ...ME, app: { ...ME.app, status: "revoked" } }), { email }) as { reason: string }).reason, "no-access");
  assert.equal((decideAccess(ok({ ...ME, person: null } as never), { email }) as { reason: string }).reason, "no-access");
  assert.equal((decideAccess(ok(), { email, roles: ["controller"] }) as { reason: string }).reason, "no-role");
  assert.equal(
    (decideAccess({ kind: "unavailable", error: new Error("x"), timedOut: true }, { email }) as { reason: string }).reason,
    "unavailable",
  );
  assert.equal((decideAccess(ok(), { email }, false) as { reason: string }).reason, "gatekeeper-unconfigured");
});

test("clerkPersonFrom needs a verified primary address and never falls back to another", () => {
  const user = {
    id: "u1",
    primaryEmailAddressId: "e1",
    emailAddresses: [
      { id: "e1", emailAddress: "Ada@CarbonCrei.com", verification: { status: "unverified" } },
      { id: "e2", emailAddress: "ada@other.com", verification: { status: "verified" } },
    ],
    firstName: "Ada",
    lastName: null,
  };
  assert.deepEqual(clerkPersonFrom(user), { reason: "unverified-email", email: "Ada@CarbonCrei.com" });
  user.emailAddresses[0].verification.status = "verified";
  assert.deepEqual(clerkPersonFrom({ ...user, imageUrl: "https://img", hasImage: false }), {
    userId: "u1",
    email: "ada@carboncrei.com",
    name: "Ada",
    imageUrl: null,
  });
  assert.deepEqual(clerkPersonFrom(null), { reason: "signed-out" });
});

test("the launcher links only https, marks the current app and always lists it", () => {
  assert.equal(launcherHref("javascript:alert(1)"), null);
  assert.equal(launcherHref("http://x.example"), null);
  const sections = launcherSections(parseMe(ME)!.apps, { key: "atlas", name: "Atlas" });
  assert.deepEqual(
    sections.map((s) => s.apps.map((a) => [a.name, a.href, a.current ?? false])),
    [
      [
        ["Atlas", "https://atlas.example", true],
        ["Gatekeeper", null, false],
      ],
      [["Slack", "https://slack.com", false]],
    ],
  );
  const missing = launcherSections([], { key: "hirelitt", name: "Hirelitt" });
  assert.deepEqual(missing[0].apps, [{ key: "hirelitt", name: "Hirelitt", href: null, current: true }]);
});

test("chrome fails soft: a failed answer still draws the person and a failed launcher", () => {
  const chrome = chromeFrom({
    app: { key: "atlas", name: "Atlas" },
    person: { name: "Clerk Name", email: "ada@carboncrei.com", imageUrl: null },
    me: { kind: "unavailable", error: new Error("down"), timedOut: false },
    gatekeeperUrl: null,
  });
  assert.equal(chrome.person.name, "Clerk Name");
  assert.equal(chrome.launcher.failed, true);
  assert.equal(chrome.theme, null);
  const good = chromeFrom({ ...chrome, app: { key: "atlas", name: "Atlas" }, person: chrome.person, me: ok(), gatekeeperUrl: null });
  assert.equal(good.person.name, "Ada Lovelace");
  assert.equal(good.theme, "light");
});

test("matchesPath matches on segment boundaries only", () => {
  assert.ok(matchesPath("/book/abc", ["/book"]));
  assert.ok(matchesPath("/book", ["/book/"]));
  assert.ok(!matchesPath("/bookings", ["/book"]));
  assert.ok(matchesPath("/", ["/"]));
  assert.ok(!matchesPath("/people", ["/"]));
  assert.ok(matchesPath("/api/cron/x", [/^\/api\/cron\//]));
});

test("safeCallbackPath keeps a local path and refuses everything else", () => {
  assert.equal(safeCallbackPath("/people?tab=a#x"), "/people?tab=a#x");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:x", "", null]) {
    assert.equal(safeCallbackPath(bad), "/", String(bad));
  }
  assert.equal(safeCallbackPath("/sign-in?x=1", ["/sign-in"]), "/");
  assert.equal(signInUrl("/sign-in", "/people?x=1"), "/sign-in?callbackUrl=%2Fpeople%3Fx%3D1");
  assert.equal(signInUrl("/sign-in", "/"), "/sign-in");
});

test("every denial has copy, naming the app", () => {
  const copy = denialCopy({ reason: "no-access", email: "ada@carboncrei.com" }, "Atlas");
  assert.match(copy.title, /Atlas/);
  assert.match(copy.body, /ada@carboncrei.com/);
});
