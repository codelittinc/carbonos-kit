"use client";
import {
  CarbonAccountMenu,
  CarbonAppLauncher,
  CarbonDenied,
  CarbonHeader,
  CarbonHeaderActions,
  CarbonProviders,
  useCarbonChrome
} from "./chunk-OXMGZUH3.js";

// src/next/client.tsx
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AuthenticateWithRedirectCallback,
  ClerkFailed,
  ClerkLoaded,
  ClerkLoading,
  useAuth,
  useClerk
} from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import { Button, ProductMark, SignInPage, SignOutPage } from "@codelittinc/carbon-design-system";

// src/core/paths.ts
function matchesPath(pathname, rules) {
  return rules.some((rule) => {
    if (typeof rule !== "string") return rule.test(pathname);
    const prefix = rule.replace(/\/+$/, "") || "/";
    if (prefix === "/") return pathname === "/";
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
  });
}
function safeCallbackPath(raw, authPaths = []) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  let url;
  try {
    url = new URL(raw, "http://local.invalid");
  } catch {
    return "/";
  }
  if (url.origin !== "http://local.invalid") return "/";
  if (matchesPath(url.pathname, authPaths)) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

// src/next/client.tsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var noop = () => {
};
function CarbonClientProviders({
  children,
  theme
}) {
  return /* @__PURE__ */ jsx(CarbonProviders, { theme, children });
}
function useClerkChrome(signOutPath, beforeSignOut) {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  return {
    getToken: () => getToken(),
    onSignOut: async () => {
      beforeSignOut?.();
      await signOut({ redirectUrl: signOutPath });
    }
  };
}
function NextCarbonHeader({ signOutPath = "/sign-out", beforeSignOut, ...props }) {
  return /* @__PURE__ */ jsx(CarbonHeader, { ...props, ...useClerkChrome(signOutPath, beforeSignOut) });
}
function NextCarbonHeaderActions({
  signOutPath = "/sign-out",
  beforeSignOut,
  ...props
}) {
  return /* @__PURE__ */ jsx(CarbonHeaderActions, { ...props, ...useClerkChrome(signOutPath, beforeSignOut) });
}
function NextCarbonAccountMenu({
  signOutPath = "/sign-out",
  beforeSignOut,
  ...props
}) {
  const { onSignOut } = useClerkChrome(signOutPath, beforeSignOut);
  return /* @__PURE__ */ jsx(CarbonAccountMenu, { ...props, onSignOut });
}
function CarbonSignIn({
  appName,
  configured,
  callbackPath = "/sign-in/sso-callback",
  authPaths = ["/sign-in", "/sign-out", "/denied"],
  supportHref
}) {
  if (!configured) return /* @__PURE__ */ jsx(SignInPage, { appName, onSignIn: noop, status: "unavailable", supportHref });
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(ClerkLoading, { children: /* @__PURE__ */ jsx(SignInPage, { appName, onSignIn: noop, status: "loading", supportHref }) }),
    /* @__PURE__ */ jsx(ClerkLoaded, { children: /* @__PURE__ */ jsx(Suspense, { fallback: /* @__PURE__ */ jsx(SignInPage, { appName, onSignIn: noop, status: "loading", supportHref }), children: /* @__PURE__ */ jsx(ConnectedSignIn, { appName, callbackPath, authPaths, supportHref }) }) }),
    /* @__PURE__ */ jsx(ClerkFailed, { children: /* @__PURE__ */ jsx(SignInPage, { appName, onSignIn: noop, status: "unavailable", supportHref }) })
  ] });
}
function ConnectedSignIn({
  appName,
  callbackPath,
  authPaths,
  supportHref
}) {
  const { signIn } = useSignIn();
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const destination = safeCallbackPath(params.get("callbackUrl"), authPaths);
  async function start() {
    if (pending || !signIn) return;
    setPending(true);
    setError(null);
    try {
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `${callbackPath}?callbackUrl=${encodeURIComponent(destination)}`,
        redirectUrlComplete: destination,
        continueSignIn: false
      });
    } catch {
      setError("Sign-in couldn\u2019t start. Check your connection and try again.");
      setPending(false);
    }
  }
  return /* @__PURE__ */ jsx(
    SignInPage,
    {
      appName,
      onSignIn: start,
      status: pending ? "pending" : "ready",
      error,
      supportHref,
      children: /* @__PURE__ */ jsx("div", { id: "clerk-captcha" })
    }
  );
}
function CarbonSsoCallback(props) {
  return /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx(SsoCallback, { ...props }) });
}
function SsoCallback({
  appName,
  signInPath = "/sign-in",
  authPaths = ["/sign-in", "/sign-out", "/denied"]
}) {
  const params = useSearchParams();
  const destination = safeCallbackPath(params.get("callbackUrl"), authPaths);
  return /* @__PURE__ */ jsxs("main", { className: "flex min-h-svh flex-col items-center justify-center gap-6 bg-bg px-6 text-center", children: [
    /* @__PURE__ */ jsx(ProductMark, { name: appName }),
    /* @__PURE__ */ jsx("p", { role: "status", className: "text-sm text-text-secondary", children: "Finishing your sign-in\u2026" }),
    /* @__PURE__ */ jsx(
      AuthenticateWithRedirectCallback,
      {
        signInForceRedirectUrl: destination,
        signUpForceRedirectUrl: destination
      }
    ),
    /* @__PURE__ */ jsx(Button, { asChild: true, variant: "ghost", children: /* @__PURE__ */ jsx("a", { href: signInPath, children: "Return to sign-in" }) })
  ] });
}
function CarbonSignOut({
  appName,
  configured,
  signInPath = "/sign-in",
  signOutPath = "/sign-out",
  beforeSignOut,
  supportHref
}) {
  if (!configured) {
    return /* @__PURE__ */ jsx(SignOutPage, { appName, onSignOut: noop, onSignIn: noop, status: "unavailable", supportHref });
  }
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(ClerkLoading, { children: /* @__PURE__ */ jsx(SignOutPage, { appName, onSignOut: noop, onSignIn: noop, status: "loading", supportHref }) }),
    /* @__PURE__ */ jsx(ClerkLoaded, { children: /* @__PURE__ */ jsx(
      ConnectedSignOut,
      {
        appName,
        signInPath,
        signOutPath,
        beforeSignOut,
        supportHref
      }
    ) }),
    /* @__PURE__ */ jsx(ClerkFailed, { children: /* @__PURE__ */ jsx(SignOutPage, { appName, onSignOut: noop, onSignIn: noop, status: "unavailable", supportHref }) })
  ] });
}
function ConnectedSignOut({
  appName,
  signInPath,
  signOutPath,
  beforeSignOut,
  supportHref
}) {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { signOut } = useClerk();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  async function end() {
    if (pending || !isLoaded || !isSignedIn) return;
    setPending(true);
    setError(null);
    try {
      beforeSignOut?.();
      await signOut({ redirectUrl: signOutPath });
    } catch {
      setError("Sign-out couldn\u2019t finish. Check your connection and try again.");
      setPending(false);
    }
  }
  return /* @__PURE__ */ jsx(
    SignOutPage,
    {
      appName,
      onSignOut: end,
      onSignIn: () => router.push(signInPath),
      onCancel: () => router.push("/"),
      status: !isLoaded ? "loading" : !isSignedIn ? "signed-out" : pending ? "pending" : "ready",
      error,
      supportHref
    }
  );
}
export {
  CarbonAccountMenu,
  CarbonAppLauncher,
  CarbonClientProviders,
  CarbonDenied,
  CarbonHeader,
  CarbonHeaderActions,
  CarbonProviders,
  CarbonSignIn,
  CarbonSignOut,
  CarbonSsoCallback,
  NextCarbonAccountMenu,
  NextCarbonHeader,
  NextCarbonHeaderActions,
  useCarbonChrome
};
//# sourceMappingURL=next-client.js.map