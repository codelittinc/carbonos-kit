/**
 * The Clerk-wired client half of the Next adapter: the sign-in, OAuth callback
 * and sign-out pages, and the header actions with Clerk's token and sign-out
 * passed in. Clerk owns the session; the design system owns every pixel.
 */
import { Suspense, useState, type ReactElement, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AuthenticateWithRedirectCallback,
  ClerkFailed,
  ClerkLoaded,
  ClerkLoading,
  useAuth,
  useClerk,
} from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import { Button, ProductMark, SignInPage, SignOutPage } from "@codelittinc/carbon-design-system";
import { safeCallbackPath } from "../core/paths";
import {
  CarbonAccountMenu,
  CarbonHeader,
  CarbonHeaderActions,
  CarbonProviders,
  type CarbonAccountMenuProps,
  type CarbonHeaderActionsProps,
  type CarbonHeaderProps,
} from "../react";

export * from "../react";

const noop = () => {};

export function CarbonClientProviders({
  children,
  theme,
}: {
  children: ReactNode;
  theme?: "light" | "dark" | null;
}): ReactElement {
  return <CarbonProviders theme={theme}>{children}</CarbonProviders>;
}

/** Clerk's `getToken`, `signOut` and router for the shared chrome. */
function useClerkChrome(signOutPath: string, beforeSignOut?: () => void) {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  return {
    getToken: () => getToken(),
    onSignOut: async () => {
      beforeSignOut?.();
      // The first click ends the session; the signed-out page confirms it.
      await signOut({ redirectUrl: signOutPath });
    },
  };
}

type Wired<T> = Omit<T, "onSignOut" | "getToken"> & {
  signOutPath?: string;
  /** Runs before Clerk signs out, e.g. `posthog.reset()`. */
  beforeSignOut?: () => void;
};

export function NextCarbonHeader({ signOutPath = "/sign-out", beforeSignOut, ...props }: Wired<CarbonHeaderProps>) {
  return <CarbonHeader {...props} {...useClerkChrome(signOutPath, beforeSignOut)} />;
}

export function NextCarbonHeaderActions({
  signOutPath = "/sign-out",
  beforeSignOut,
  ...props
}: Wired<CarbonHeaderActionsProps>) {
  return <CarbonHeaderActions {...props} {...useClerkChrome(signOutPath, beforeSignOut)} />;
}

export function NextCarbonAccountMenu({
  signOutPath = "/sign-out",
  beforeSignOut,
  ...props
}: Wired<CarbonAccountMenuProps>) {
  const { onSignOut } = useClerkChrome(signOutPath, beforeSignOut);
  return <CarbonAccountMenu {...props} onSignOut={onSignOut} />;
}

export interface CarbonSignInProps {
  appName: string;
  /** Whether Clerk's keys are set (`isClerkConfigured()`, read on the server). */
  configured: boolean;
  /** Where Clerk returns from Google. Default `/sign-in/sso-callback`. */
  callbackPath?: string;
  /** The app's auth pages, never used as a destination after sign-in. */
  authPaths?: string[];
  supportHref?: string;
}

/**
 * `/sign-in`. Google through Clerk, always a fresh OAuth attempt (a retried
 * one can otherwise resolve without navigating), returning to the page they
 * were sent from — only ever a path on this app.
 */
export function CarbonSignIn({
  appName,
  configured,
  callbackPath = "/sign-in/sso-callback",
  authPaths = ["/sign-in", "/sign-out", "/denied"],
  supportHref,
}: CarbonSignInProps): ReactElement {
  if (!configured) return <SignInPage appName={appName} onSignIn={noop} status="unavailable" supportHref={supportHref} />;
  return (
    <>
      <ClerkLoading>
        <SignInPage appName={appName} onSignIn={noop} status="loading" supportHref={supportHref} />
      </ClerkLoading>
      <ClerkLoaded>
        {/* useSearchParams needs a boundary, whatever the page's rendering mode. */}
        <Suspense fallback={<SignInPage appName={appName} onSignIn={noop} status="loading" supportHref={supportHref} />}>
          <ConnectedSignIn appName={appName} callbackPath={callbackPath} authPaths={authPaths} supportHref={supportHref} />
        </Suspense>
      </ClerkLoaded>
      <ClerkFailed>
        <SignInPage appName={appName} onSignIn={noop} status="unavailable" supportHref={supportHref} />
      </ClerkFailed>
    </>
  );
}

function ConnectedSignIn({
  appName,
  callbackPath,
  authPaths,
  supportHref,
}: {
  appName: string;
  callbackPath: string;
  authPaths: string[];
  supportHref?: string;
}) {
  const { signIn } = useSignIn();
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
        continueSignIn: false,
      });
    } catch {
      setError("Sign-in couldn’t start. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <SignInPage
      appName={appName}
      onSignIn={start}
      status={pending ? "pending" : "ready"}
      error={error}
      supportHref={supportHref}
    >
      <div id="clerk-captcha" />
    </SignInPage>
  );
}

/** `/sign-in/sso-callback`: Clerk finishes the OAuth round trip here. */
export function CarbonSsoCallback(props: { appName: string; signInPath?: string; authPaths?: string[] }): ReactElement {
  return (
    <Suspense fallback={null}>
      <SsoCallback {...props} />
    </Suspense>
  );
}

function SsoCallback({
  appName,
  signInPath = "/sign-in",
  authPaths = ["/sign-in", "/sign-out", "/denied"],
}: {
  appName: string;
  signInPath?: string;
  authPaths?: string[];
}): ReactElement {
  const params = useSearchParams();
  const destination = safeCallbackPath(params.get("callbackUrl"), authPaths);
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-bg px-6 text-center">
      <ProductMark name={appName} />
      <p role="status" className="text-sm text-text-secondary">
        Finishing your sign-in…
      </p>
      <AuthenticateWithRedirectCallback
        signInForceRedirectUrl={destination}
        signUpForceRedirectUrl={destination}
      />
      <Button asChild variant="ghost">
        <a href={signInPath}>Return to sign-in</a>
      </Button>
    </main>
  );
}

export interface CarbonSignOutProps {
  appName: string;
  configured: boolean;
  signInPath?: string;
  signOutPath?: string;
  /** Runs before Clerk signs out, e.g. `posthog.reset()`. */
  beforeSignOut?: () => void;
  supportHref?: string;
}

/**
 * `/sign-out`. A direct visit never signs anybody out: it asks first, so a
 * prefetched or pasted link cannot end a session. Somebody refused must be
 * able to reach it too, to switch accounts.
 */
export function CarbonSignOut({
  appName,
  configured,
  signInPath = "/sign-in",
  signOutPath = "/sign-out",
  beforeSignOut,
  supportHref,
}: CarbonSignOutProps): ReactElement {
  if (!configured) {
    return <SignOutPage appName={appName} onSignOut={noop} onSignIn={noop} status="unavailable" supportHref={supportHref} />;
  }
  return (
    <>
      <ClerkLoading>
        <SignOutPage appName={appName} onSignOut={noop} onSignIn={noop} status="loading" supportHref={supportHref} />
      </ClerkLoading>
      <ClerkLoaded>
        <ConnectedSignOut
          appName={appName}
          signInPath={signInPath}
          signOutPath={signOutPath}
          beforeSignOut={beforeSignOut}
          supportHref={supportHref}
        />
      </ClerkLoaded>
      <ClerkFailed>
        <SignOutPage appName={appName} onSignOut={noop} onSignIn={noop} status="unavailable" supportHref={supportHref} />
      </ClerkFailed>
    </>
  );
}

function ConnectedSignOut({
  appName,
  signInPath,
  signOutPath,
  beforeSignOut,
  supportHref,
}: Required<Pick<CarbonSignOutProps, "appName" | "signInPath" | "signOutPath">> &
  Pick<CarbonSignOutProps, "beforeSignOut" | "supportHref">) {
  // A session waiting on an extra sign-in task still needs signing out.
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { signOut } = useClerk();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function end() {
    if (pending || !isLoaded || !isSignedIn) return;
    setPending(true);
    setError(null);
    try {
      beforeSignOut?.();
      await signOut({ redirectUrl: signOutPath });
    } catch {
      setError("Sign-out couldn’t finish. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <SignOutPage
      appName={appName}
      onSignOut={end}
      onSignIn={() => router.push(signInPath)}
      onCancel={() => router.push("/")}
      status={!isLoaded ? "loading" : !isSignedIn ? "signed-out" : pending ? "pending" : "ready"}
      error={error}
      supportHref={supportHref}
    />
  );
}
