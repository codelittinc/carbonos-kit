# @codelittinc/carbonos-kit

One way for every CarbonOS app to sign people in, check they may be there,
and draw the shared chrome: the app launcher, the avatar menu, light/dark mode,
and the sign-in, sign-out and denied pages.

The design system owns every pixel. This package owns the wiring: Clerk for
*who is this*, Gatekeeper's `GET /api/me?app=<key>` for *may they be here,
and as what*, and one shared answer per request that the gate, the launcher,
the avatar and the theme all read.

## Install

```sh
pnpm add github:codelittinc/carbonos-kit#<sha>
```

`dist/` is committed, so nothing builds on install. Pin a SHA, like the design
system.

| Entry | For | Use |
|---|---|---|
| `@codelittinc/carbonos-kit` | any server | Gatekeeper client, `decideAccess`, Clerk identity, launcher, path rules, denial copy |
| `…/next/proxy` | Next `proxy.ts` | `carbonProxy()`: the session wall |
| `…/next` | Next server | `defineCarbonAuth()`, `<CarbonApp>` |
| `…/next/client` | Next client | `CarbonSignIn`, `CarbonSsoCallback`, `CarbonSignOut`, `NextCarbonHeader`, `NextCarbonHeaderActions`, `NextCarbonAccountMenu` |
| `…/express` | Express | `createCarbonExpress()`: `gate()`, `chromeRoute()`, `viewerOf()` |
| `…/react` | any React (Vite SPA) | `CarbonHeader`, `CarbonHeaderActions`, `CarbonAppLauncher`, `CarbonAccountMenu`, `CarbonDenied`, `CarbonProviders`, `useCarbonChrome()` |

Environment: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (or
`CLERK_PUBLISHABLE_KEY` for Express), `GATEKEEPER_URL`. Each app's origin
must be in Gatekeeper's `API_AUTHORIZED_PARTIES`, or `/api/me` refuses its
tokens. Unset keys are a supported state: the app boots and says sign-in is
not set up.

## Next.js

```ts
// src/proxy.ts
import { carbonProxy } from "@codelittinc/carbonos-kit/next/proxy";
export const proxy = carbonProxy({
  publicPaths: ["/book"],                     // anybody; Clerk still runs
  sessionlessPaths: [/^\/api\/cron\//],       // authenticate themselves; no Clerk
});
export const config = { matcher: ["/((?!_next/static|_next/image|.*\\.[^/]+$).*)"] };
```

```ts
// src/lib/carbon.ts
import { defineCarbonAuth } from "@codelittinc/carbonos-kit/next";
export const carbon = defineCarbonAuth({ app: "hirelitt", appName: "Hirelitt" });
```

```tsx
// src/app/layout.tsx
import { CarbonApp } from "@codelittinc/carbonos-kit/next";
import { NextCarbonHeader } from "@codelittinc/carbonos-kit/next/client";
import { carbon } from "@/lib/carbon";

export default async function RootLayout({ children }) {
  const chrome = await carbon.getChrome();       // null when refused or signed out
  return (
    <CarbonApp theme={chrome?.theme}>
      {chrome && <NextCarbonHeader chrome={chrome} nav={<Nav />} brandLink={<Link href="/" />} />}
      {children}
    </CarbonApp>
  );
}
```

```tsx
// every page, FIRST line
const viewer = await carbon.requireSession();                       // any active grant
const admin = await carbon.requireSession((v) => v.roles.includes("admin"));
```

```tsx
// src/app/sign-in/page.tsx, sign-in/sso-callback/page.tsx, sign-out/page.tsx
import { isClerkConfigured } from "@codelittinc/carbonos-kit";
import { CarbonSignIn } from "@codelittinc/carbonos-kit/next/client";
export const dynamic = "force-dynamic";
export default () => <CarbonSignIn appName="Hirelitt" configured={isClerkConfigured()} />;
```

### The gate is the page's first line, never the layout

Next renders a layout and its page concurrently. A layout that swaps in a
denial screen has already run every query on the page behind it and put the
results in the RSC payload. So:

- the **proxy** answers only "is somebody signed in", and sends them to sign in;
- **`<CarbonApp>` and the header** are chrome: they never decide access;
- **`requireSession()`** on every page (and `assertSession()` in every server
  action and route handler) is what protects data.

### An app with its own rules

The default rule is an active Gatekeeper grant on the app. An app that keeps
its own user rows, or its own allowlist, decides in `authorize`, and still
gets the session, the shared Gatekeeper answer and the chrome:

```ts
export const carbon = defineCarbonAuth<HirelittViewer>({
  app: "hirelitt",
  appName: "Hirelitt",
  authorize: async ({ person, gatekeeper }) => {
    const access = await gatekeeper({ roles: ["recruiter", "admin"] });
    if (isDenial(access)) return access;
    const row = await findOrCreateUser(person, access.person.id);
    return row.disabledAt
      ? { reason: "app", code: "disabled", email: person.email, message: "Your Hirelitt account is disabled." }
      : { ...row, roles: access.roles };
  },
});
```

Gatekeeper itself passes `resolveMe` to answer `/api/me` in-process, since it
cannot call itself over HTTP.

## Express (and the server behind a SPA)

```ts
import { clerkMiddleware } from "@clerk/express";
import { createCarbonExpress } from "@codelittinc/carbonos-kit/express";

const carbon = createCarbonExpress({ app: "atlas", appName: "Atlas", authorize });
app.use(clerkMiddleware());
app.get("/api/carbon/chrome", carbon.chromeRoute());     // the SPA's header data
app.use("/api", carbon.gate());                          // 401 JSON / 302 for a navigation
app.use("/api/admin", carbon.gate((v) => v.role === "admin"));
app.get("/api/me-ish", (req, res) => res.json(carbon.viewerOf(res)));
```

```tsx
// the SPA
import { CarbonHeaderActions, CarbonDenied, useCarbonChrome } from "@codelittinc/carbonos-kit/react";
const state = useCarbonChrome();          // redirects to sign-in on 401
if (state.status === "ready") <CarbonHeaderActions chrome={state.chrome} onSignOut={signOut} />;
```

## Rules this package keeps for every app

- The address is Clerk's **verified primary**, lowercased, never a fallback to
  another address on the account.
- **Fail closed.** Gatekeeper down, Clerk down, or an `authorize` that throws
  is a refusal (`unavailable`), never a pass.
- **No caching across requests.** A revoke in Gatekeeper lands on the person's
  next request. Within one request, one Gatekeeper call serves the gate and the
  chrome.
- **Chrome fails soft.** A launcher that cannot load says so; it never takes
  down the page somebody asked for.
- The launcher links **only `https:`** URLs.
- A sign-in callback is **only ever a path on this app**, never an auth page.
- A direct visit to `/sign-out` **asks first**; the account menu's Sign out
  ends the session on the first click.

## Developing

```sh
pnpm install
pnpm test        # unit tests: core rules and the Express gate
pnpm typecheck
pnpm build       # then commit dist/ — CI fails if it is stale
```

Bump `version` with every change (semver), and pin the new SHA in the apps.
