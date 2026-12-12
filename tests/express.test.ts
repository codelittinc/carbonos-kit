import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { createCarbonExpress, type ClerkExpressDeps } from "../src/express";

const VERIFIED = {
  id: "u1",
  primaryEmailAddressId: "e1",
  emailAddresses: [{ id: "e1", emailAddress: "ada@carboncrei.com", verification: { status: "verified" } }],
  firstName: "Ada",
  lastName: "Lovelace",
  imageUrl: "https://img/ada.png",
};

function clerk(userId: string | null): ClerkExpressDeps {
  return {
    getAuth: () => ({ userId, getToken: async () => (userId ? "tok" : null) }),
    getUser: async () => VERIFIED,
  };
}

const gatekeeperFetch = (status = "active") =>
  (async () =>
    new Response(
      JSON.stringify({
        person: { id: "p1", name: "Ada L.", email: "ada@carboncrei.com", organizations: [] },
        app: { key: "atlas", status, roles: ["standard"] },
        apps: [{ key: "atlas", name: "Atlas", url: "https://atlas.example", kind: "carbonos" }],
        preferences: { theme: "dark" },
      }),
      { status: 200 },
    )) as unknown as typeof fetch;

async function serve(app: express.Express) {
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}

test("signed out: a fetch gets 401 with the sign-in URL, a navigation is redirected", async () => {
  const carbon = createCarbonExpress({ app: "atlas", appName: "Atlas", gatekeeperUrl: "https://gk", clerk: clerk(null), fetch: gatekeeperFetch() });
  const app = express();
  app.get("/api/data", carbon.gate(), (_req, res) => res.json({ ok: true }));
  const { base, close } = await serve(app);
  try {
    const api = await fetch(`${base}/api/data`, { headers: { Accept: "application/json", Referer: `${base}/loans?x=1` } });
    assert.equal(api.status, 401);
    assert.equal((await api.json()).signInUrl, "/sign-in?callbackUrl=%2Floans%3Fx%3D1");
    const nav = await fetch(`${base}/api/data`, { headers: { Accept: "text/html" }, redirect: "manual" });
    assert.equal(nav.status, 302);
    assert.equal(nav.headers.get("location"), "/sign-in?callbackUrl=%2Fapi%2Fdata");
  } finally {
    await close();
  }
});

test("the default rule admits an active Gatekeeper grant and refuses a revoked one", async () => {
  for (const [status, expected] of [["active", 200], ["revoked", 403]] as const) {
    const carbon = createCarbonExpress({ app: "atlas", appName: "Atlas", gatekeeperUrl: "https://gk", clerk: clerk("u1"), fetch: gatekeeperFetch(status) });
    const app = express();
    app.get("/api/data", carbon.gate(), (_req, res) => res.json({ roles: carbon.viewerOf(res).roles }));
    const { base, close } = await serve(app);
    try {
      const res = await fetch(`${base}/api/data`, { headers: { Accept: "application/json" } });
      assert.equal(res.status, expected);
      if (expected === 200) assert.deepEqual((await res.json()).roles, ["standard"]);
      else assert.equal((await res.json()).code, "no-access");
    } finally {
      await close();
    }
  }
});

test("an app's own authorize decides, and a page check narrows it", async () => {
  const carbon = createCarbonExpress<{ role: string }>({
    app: "atlas",
    appName: "Atlas",
    gatekeeperUrl: "https://gk",
    clerk: clerk("u1"),
    fetch: gatekeeperFetch("revoked"),
    authorize: async ({ person }) => (person.email === "ada@carboncrei.com" ? { role: "standard" } : { reason: "no-access", email: person.email }),
  });
  const app = express();
  app.get("/api/data", carbon.gate(), (_req, res) => res.json(carbon.viewerOf(res)));
  app.get("/api/admin", carbon.gate((v) => v.role === "admin"), (_req, res) => res.json({}));
  app.get("/api/carbon/chrome", carbon.chromeRoute());
  const { base, close } = await serve(app);
  try {
    assert.equal((await fetch(`${base}/api/data`)).status, 200);
    const admin = await fetch(`${base}/api/admin`);
    assert.equal(admin.status, 403);
    assert.equal((await admin.json()).code, "no-role");
    const chrome = await (await fetch(`${base}/api/carbon/chrome`)).json();
    assert.equal(chrome.person.name, "Ada L.");
    assert.equal(chrome.person.imageUrl, "https://img/ada.png");
    assert.equal(chrome.theme, "dark");
    assert.equal(chrome.launcher.sections[0].apps[0].current, true);
  } finally {
    await close();
  }
});

test("an authorize that throws is refused as unavailable, never let in", async () => {
  const carbon = createCarbonExpress({
    app: "atlas",
    appName: "Atlas",
    clerk: clerk("u1"),
    onError: () => {},
    authorize: async () => {
      throw new Error("db down");
    },
  });
  const app = express();
  app.get("/api/data", carbon.gate(), (_req, res) => res.json({}));
  const { base, close } = await serve(app);
  try {
    assert.equal((await fetch(`${base}/api/data`)).status, 503);
  } finally {
    await close();
  }
});
