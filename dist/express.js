import {
  chromeFrom,
  createGatekeeperClient,
  decideAccess,
  denialCopy,
  isDenial,
  normalizeBaseUrl
} from "./chunk-SMYIIVDJ.js";
import {
  clerkPersonFrom,
  signInUrl
} from "./chunk-TSZJWZHH.js";

// src/express/index.ts
var STATE = /* @__PURE__ */ Symbol.for("carbonos-kit.session");
function createCarbonExpress(config) {
  const signInPath = config.signInPath ?? "/sign-in";
  const gatekeeperUrl = () => normalizeBaseUrl(config.gatekeeperUrl ?? process.env.GATEKEEPER_URL);
  const onError = config.onError ?? ((e) => console.error("[carbonos-kit]", e));
  let clerkDeps = null;
  const clerk = () => config.clerk ? Promise.resolve(config.clerk) : clerkDeps ??= import("@clerk/express").then(
    (m) => ({
      getAuth: (req) => m.getAuth(req),
      getUser: (id) => m.clerkClient.users.getUser(id)
    })
  );
  function state(req) {
    const holder = req;
    const existing = holder[STATE];
    if (existing) return existing;
    const created = { person: readPerson(req) };
    holder[STATE] = created;
    return created;
  }
  async function readPerson(req) {
    let deps;
    try {
      deps = await clerk();
    } catch (error) {
      onError(error);
      return { reason: "unconfigured" };
    }
    const { userId } = deps.getAuth(req);
    if (!userId) return { reason: "signed-out" };
    try {
      return clerkPersonFrom(await deps.getUser(userId));
    } catch (error) {
      onError(error);
      return { reason: "unavailable", email: null };
    }
  }
  function me(req) {
    const s = state(req);
    s.me ??= clerk().then(
      (deps) => createGatekeeperClient({
        baseUrl: gatekeeperUrl(),
        app: config.app,
        getToken: () => deps.getAuth(req).getToken(),
        fetch: config.fetch
      }).me()
    );
    return s.me;
  }
  function resolve(req) {
    const s = state(req);
    s.resolved ??= (async () => {
      try {
        const person = await s.person;
        if (isDenial(person)) return { denial: person };
        const gatekeeper = async (options) => decideAccess(await me(req), { email: person.email, roles: options?.roles }, gatekeeperUrl() !== null);
        const authorize = config.authorize ?? ((ctx) => ctx.gatekeeper());
        const verdict = await authorize({ person, req, me: () => me(req), gatekeeper });
        return isDenial(verdict) ? { denial: verdict } : { viewer: verdict };
      } catch (error) {
        onError(error);
        return { denial: { reason: "unavailable", email: null } };
      }
    })();
    return s.resolved;
  }
  function refuse(req, res, denial) {
    const signedOut = denial.reason === "signed-out" || denial.reason === "unconfigured";
    const back = req.get("referer") ?? req.originalUrl;
    const target = signInUrl(signInPath, wantsHtml(req) ? req.originalUrl : pathOf(back));
    if (signedOut && wantsHtml(req)) {
      res.redirect(302, target);
      return;
    }
    const { title, body } = denialCopy(denial, config.appName);
    res.status(signedOut ? 401 : denial.reason === "unavailable" ? 503 : 403).json({
      error: body,
      title,
      code: denial.reason === "app" ? denial.code : denial.reason,
      ...signedOut ? { signInUrl: target } : {}
    });
  }
  function gate(check) {
    return (req, res, next) => {
      resolve(req).then(async (result) => {
        if ("denial" in result) return refuse(req, res, result.denial);
        if (check) {
          const verdict = check(result.viewer);
          if (verdict !== true) {
            const person = await state(req).person;
            const email = isDenial(person) ? "" : person.email;
            return refuse(req, res, verdict === false ? { reason: "no-role", email } : verdict);
          }
        }
        res.locals.carbonViewer = result.viewer;
        next();
      }, next);
    };
  }
  function viewerOf(res) {
    if (!("carbonViewer" in res.locals)) throw new Error("viewerOf() outside a carbon.gate() handler");
    return res.locals.carbonViewer;
  }
  function chromeRoute() {
    return (req, res, next) => {
      resolve(req).then(async (result) => {
        if ("denial" in result) return refuse(req, res, result.denial);
        const person = await state(req).person;
        if (isDenial(person)) return refuse(req, res, person);
        const answer = await me(req).catch(() => null);
        const chrome = chromeFrom({
          app: { key: config.app, name: config.appName },
          person,
          me: answer,
          // No Clerk in an SPA's browser to sign logo requests: initials.
          gatekeeperUrl: null
        });
        res.set("Cache-Control", "private, no-store").json(chrome);
      }, next);
    };
  }
  return { resolve, gate, viewerOf, chromeRoute, me };
}
function wantsHtml(req) {
  return (req.headers.accept ?? "").includes("text/html");
}
function pathOf(url) {
  try {
    const u = new URL(url, "http://local.invalid");
    return `${u.pathname}${u.search}`;
  } catch {
    return "/";
  }
}
export {
  createCarbonExpress
};
//# sourceMappingURL=express.js.map