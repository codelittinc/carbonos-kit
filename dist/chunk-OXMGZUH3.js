"use client";

// src/react/index.tsx
import { useEffect, useState } from "react";
import {
  AccountMenu,
  AccountMenuItem,
  AccountMenuSeparator,
  AccountMenuThemeItem,
  AppLauncher,
  Button,
  EmptyState,
  ProductMark,
  ThemeProvider,
  ToastProvider,
  TooltipProvider,
  useTheme
} from "@codelittinc/carbon-design-system";

// src/core/access.ts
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

// src/react/index.tsx
import { jsx, jsxs } from "react/jsx-runtime";
function CarbonProviders({ children, theme = null, onThemeChange }) {
  return /* @__PURE__ */ jsxs(ThemeProvider, { onThemeChange, children: [
    /* @__PURE__ */ jsx(SavedTheme, { theme }),
    /* @__PURE__ */ jsx(ToastProvider, { children: /* @__PURE__ */ jsx(TooltipProvider, { children }) })
  ] });
}
function SavedTheme({ theme }) {
  const { theme: current, setTheme } = useTheme();
  const [applied, setApplied] = useState(false);
  useEffect(() => {
    if (applied || !theme) return;
    setApplied(true);
    if (theme !== current) setTheme(theme);
  }, [applied, current, setTheme, theme]);
  return null;
}
function CarbonAppLauncher({ chrome, getToken, className }) {
  const { sections, failed, gatekeeperUrl } = chrome.launcher;
  return /* @__PURE__ */ jsx(
    AppLauncher,
    {
      sections,
      className,
      logos: gatekeeperUrl && getToken ? { baseUrl: gatekeeperUrl, getToken } : void 0,
      notice: failed ? "Your other apps couldn\u2019t load. Try again in a minute." : void 0
    }
  );
}
function CarbonAccountMenu({
  chrome,
  onSignOut,
  link,
  active,
  showName,
  children
}) {
  const [pending, setPending] = useState(false);
  async function signOut() {
    if (pending) return;
    setPending(true);
    try {
      await onSignOut();
    } catch {
      setPending(false);
    }
  }
  return /* @__PURE__ */ jsxs(
    AccountMenu,
    {
      name: chrome.person.name,
      email: chrome.person.email,
      src: chrome.person.imageUrl,
      link,
      active,
      showName,
      children: [
        children,
        children ? /* @__PURE__ */ jsx(AccountMenuSeparator, {}) : null,
        /* @__PURE__ */ jsx(AccountMenuThemeItem, {}),
        /* @__PURE__ */ jsx(AccountMenuSeparator, {}),
        /* @__PURE__ */ jsx(AccountMenuItem, { onClick: signOut, disabled: pending, children: pending ? "Signing out\u2026" : "Sign out" })
      ]
    }
  );
}
function CarbonHeaderActions({ before, accountItems, getToken, ...menu }) {
  return /* @__PURE__ */ jsxs("div", { className: "flex items-center gap-2", children: [
    before,
    /* @__PURE__ */ jsx(CarbonAppLauncher, { chrome: menu.chrome, getToken }),
    /* @__PURE__ */ jsx(CarbonAccountMenu, { ...menu, children: accountItems })
  ] });
}
function CarbonHeader({ brandLink, nav, ...actions }) {
  const mark = /* @__PURE__ */ jsx(ProductMark, { name: actions.chrome.app.name });
  return /* @__PURE__ */ jsx("header", { className: "border-b border-border bg-surface", children: /* @__PURE__ */ jsxs("div", { className: "flex w-full items-center justify-between gap-4 px-4 py-2.5 sm:px-6", children: [
    /* @__PURE__ */ jsx("div", { className: "flex shrink-0 items-center", children: brandLink ? withChild(brandLink, mark) : mark }),
    /* @__PURE__ */ jsx("div", { className: "flex min-w-0 flex-1 items-center", children: nav }),
    /* @__PURE__ */ jsx(CarbonHeaderActions, { ...actions })
  ] }) });
}
function withChild(link, child) {
  const { type: Tag, props } = link;
  return /* @__PURE__ */ jsx(Tag, { ...props, children: child });
}
function CarbonDenied({
  appName,
  denial,
  signInHref = "/sign-in",
  signOutHref = "/sign-out",
  action
}) {
  const { title, body } = denialCopy(denial, appName);
  const fallback = denial.reason === "signed-out" ? /* @__PURE__ */ jsx(Button, { asChild: true, children: /* @__PURE__ */ jsx("a", { href: signInHref, children: "Sign in" }) }) : denial.reason === "unavailable" ? /* @__PURE__ */ jsx(Button, { asChild: true, children: /* @__PURE__ */ jsx("a", { href: "", children: "Try again" }) }) : denial.reason === "unconfigured" || denial.reason === "gatekeeper-unconfigured" ? null : /* @__PURE__ */ jsx(Button, { asChild: true, variant: "outline", children: /* @__PURE__ */ jsx("a", { href: signOutHref, children: "Use another account" }) });
  return /* @__PURE__ */ jsxs("main", { className: "flex min-h-svh flex-col items-center justify-center gap-8 bg-bg px-6", children: [
    /* @__PURE__ */ jsx(ProductMark, { name: appName }),
    /* @__PURE__ */ jsx(EmptyState, { title, description: body, action: action ?? fallback })
  ] });
}
function useCarbonChrome(url = "/api/carbon/chrome") {
  const [state, setState] = useState({ status: "loading" });
  useEffect(() => {
    let live = true;
    fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } }).then(async (res) => {
      const body = await res.json().catch(() => null);
      if (!live) return;
      if (res.ok && body) return setState({ status: "ready", chrome: body });
      if (res.status === 401 && typeof body?.signInUrl === "string") {
        window.location.assign(body.signInUrl);
        return;
      }
      setState({
        status: "refused",
        title: typeof body?.title === "string" ? body.title : "Something went wrong",
        error: typeof body?.error === "string" ? body.error : "Try again in a minute.",
        code: typeof body?.code === "string" ? body.code : "unavailable"
      });
    }).catch(() => {
      if (live) setState({ status: "refused", title: "We can\u2019t reach the server", error: "Check your connection and try again.", code: "unavailable" });
    });
    return () => {
      live = false;
    };
  }, [url]);
  return state;
}

export {
  CarbonProviders,
  CarbonAppLauncher,
  CarbonAccountMenu,
  CarbonHeaderActions,
  CarbonHeader,
  CarbonDenied,
  useCarbonChrome
};
//# sourceMappingURL=chunk-OXMGZUH3.js.map