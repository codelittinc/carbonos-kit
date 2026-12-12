# carbonos-kit

Shared auth and app chrome for every CarbonOS app. Read README.md first: it is
the contract the apps code against.

- Every change bumps `version` in package.json (semver) and commits a fresh
  `dist/` (`pnpm build`); CI fails on a stale one. Apps pin a SHA.
- `src/core` stays framework-free: no React, Next, Clerk or Express imports.
- Client modules (`src/react`, `src/next/client.tsx`) are built with
  "use client". A server module never imports one relatively — only through
  `@codelittinc/carbonos-kit/next/client`, kept external — or the boundary is lost.
- Fail closed: an outage or a thrown `authorize` is a refusal, never a pass.
- The gate is a page's first line (`requireSession`), never a layout: Next
  renders both concurrently.
- `pnpm test` and `pnpm typecheck` before pushing.
