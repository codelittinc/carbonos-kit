// src/core/identity.ts
function clerkPersonFrom(user) {
  if (!user) return { reason: "signed-out" };
  const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== "verified") {
    return { reason: "unverified-email", email: primary?.emailAddress ?? null };
  }
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || null;
  const imageUrl = user.hasImage === false ? null : user.imageUrl ?? null;
  return { userId: user.id, email: primary.emailAddress.toLowerCase(), name, imageUrl };
}
function isClerkConfigured(env = process.env) {
  return Boolean(env.CLERK_SECRET_KEY && (env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || env.CLERK_PUBLISHABLE_KEY));
}

// src/core/paths.ts
var PATHNAME_HEADER = "x-carbon-pathname";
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
function signInUrl(signInPath, callback) {
  const destination = callback && callback !== "/" ? callback : null;
  return destination ? `${signInPath}?callbackUrl=${encodeURIComponent(destination)}` : signInPath;
}

export {
  clerkPersonFrom,
  isClerkConfigured,
  PATHNAME_HEADER,
  matchesPath,
  safeCallbackPath,
  signInUrl
};
//# sourceMappingURL=chunk-TSZJWZHH.js.map