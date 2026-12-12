import {
  chromeFrom,
  createGatekeeperClient,
  decideAccess,
  isDenial,
  normalizeBaseUrl
} from "./chunk-SMYIIVDJ.js";
import {
  PATHNAME_HEADER,
  clerkPersonFrom,
  isClerkConfigured,
  signInUrl
} from "./chunk-TSZJWZHH.js";

// src/next/server.ts
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";

// src/next/document.tsx
import { ClerkProvider } from "@clerk/nextjs";
import { themeScript } from "@codelittinc/carbon-design-system/utils";
import { CarbonClientProviders } from "@codelittinc/carbonos-kit/next/client";
import { jsx, jsxs } from "react/jsx-runtime";
function CarbonApp({
  children,
  theme = null,
  defaultTheme = "dark",
  lang = "en",
  className,
  bodyClassName,
  head,
  signInPath = "/sign-in",
  clerk = isClerkConfigured()
}) {
  const document = /* @__PURE__ */ jsxs("html", { lang, className, suppressHydrationWarning: true, children: [
    /* @__PURE__ */ jsxs("head", { children: [
      /* @__PURE__ */ jsx("script", { dangerouslySetInnerHTML: { __html: themeScript({ defaultTheme }) } }),
      head
    ] }),
    /* @__PURE__ */ jsx("body", { className: bodyClassName, children: /* @__PURE__ */ jsx(CarbonClientProviders, { theme, children }) })
  ] });
  return clerk ? /* @__PURE__ */ jsx(ClerkProvider, { signInUrl: signInPath, signUpUrl: signInPath, children: document }) : document;
}

// src/next/server.ts
var CarbonAuthError = class extends Error {
  constructor(denial) {
    super(`Not authorized: ${denial.reason}`);
    this.denial = denial;
    this.name = "CarbonAuthError";
  }
  denial;
};
function defineCarbonAuth(config) {
  const signInPath = config.signInPath ?? "/sign-in";
  const deniedPath = config.deniedPath ?? "/denied";
  const gatekeeperUrl = () => normalizeBaseUrl(config.gatekeeperUrl ?? process.env.GATEKEEPER_URL);
  const getClerkPerson = cache(async () => {
    await headers();
    if (!isClerkConfigured()) return { reason: "unconfigured" };
    const { userId } = await auth();
    if (!userId) return { reason: "signed-out" };
    try {
      return clerkPersonFrom(await currentUser());
    } catch {
      return { reason: "unavailable", email: null };
    }
  });
  const getMe = cache(async () => {
    const person = await getClerkPerson();
    if (isDenial(person)) return { kind: "unavailable", error: new Error("Nobody signed in"), timedOut: false };
    if (config.resolveMe) return config.resolveMe(person);
    return createGatekeeperClient({
      baseUrl: gatekeeperUrl(),
      app: config.app,
      getToken: async () => (await auth()).getToken()
    }).me();
  });
  const getSession = cache(async () => {
    const person = await getClerkPerson();
    if (isDenial(person)) return person;
    const gatekeeper = async (options) => decideAccess(await getMe(), { email: person.email, roles: options?.roles }, Boolean(config.resolveMe || gatekeeperUrl()));
    const authorize = config.authorize ?? ((ctx) => ctx.gatekeeper());
    return authorize({ person, me: getMe, gatekeeper });
  });
  async function refusalFor(viewer, check) {
    if (isDenial(viewer)) return viewer;
    if (!check) return null;
    const verdict = check(viewer);
    if (verdict === true) return null;
    if (verdict !== false) return verdict;
    const person = await getClerkPerson();
    return { reason: "no-role", email: isDenial(person) ? "" : person.email };
  }
  async function requireSession(check) {
    const viewer = await getSession();
    const denial = await refusalFor(viewer, check);
    if (!denial) return viewer;
    if (denial.reason === "signed-out" || denial.reason === "unconfigured") {
      const here = (await headers()).get(PATHNAME_HEADER);
      redirect(signInUrl(signInPath, here));
    }
    redirect(`${deniedPath}?reason=${encodeURIComponent(denial.reason === "app" ? denial.code : denial.reason)}`);
  }
  async function assertSession(check) {
    const viewer = await getSession();
    const denial = await refusalFor(viewer, check);
    if (denial) throw new CarbonAuthError(denial);
    return viewer;
  }
  const getChrome = cache(async () => {
    try {
      const viewer = await getSession();
      if (isDenial(viewer)) return null;
      const person = await getClerkPerson();
      if (isDenial(person)) return null;
      const me = await getMe().catch(() => null);
      return chromeFrom({
        app: { key: config.app, name: config.appName },
        person,
        me,
        gatekeeperUrl: gatekeeperUrl()
      });
    } catch {
      return null;
    }
  });
  return {
    getSession,
    requireSession,
    assertSession,
    getChrome,
    getClerkPerson,
    app: config.app,
    appName: config.appName
  };
}
export {
  CarbonApp,
  CarbonAuthError,
  defineCarbonAuth
};
//# sourceMappingURL=next.js.map