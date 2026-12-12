import * as react from 'react';
import { ReactNode, ReactElement } from 'react';
import { CarbonAccountMenuProps, CarbonHeaderProps, CarbonHeaderActionsProps } from './react.js';
export { CarbonAccountMenu, CarbonAppLauncher, CarbonAppLauncherProps, CarbonChrome, CarbonChromeState, CarbonDenial, CarbonDenied, CarbonDeniedProps, CarbonHeader, CarbonHeaderActions, CarbonProviders, CarbonProvidersProps, useCarbonChrome } from './react.js';
import '@codelittinc/carbon-design-system';

declare function CarbonClientProviders({ children, theme, }: {
    children: ReactNode;
    theme?: "light" | "dark" | null;
}): ReactElement;
type Wired<T> = Omit<T, "onSignOut" | "getToken"> & {
    signOutPath?: string;
    /** Runs before Clerk signs out, e.g. `posthog.reset()`. */
    beforeSignOut?: () => void;
};
declare function NextCarbonHeader({ signOutPath, beforeSignOut, ...props }: Wired<CarbonHeaderProps>): react.JSX.Element;
declare function NextCarbonHeaderActions({ signOutPath, beforeSignOut, ...props }: Wired<CarbonHeaderActionsProps>): react.JSX.Element;
declare function NextCarbonAccountMenu({ signOutPath, beforeSignOut, ...props }: Wired<CarbonAccountMenuProps>): react.JSX.Element;
interface CarbonSignInProps {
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
declare function CarbonSignIn({ appName, configured, callbackPath, authPaths, supportHref, }: CarbonSignInProps): ReactElement;
/** `/sign-in/sso-callback`: Clerk finishes the OAuth round trip here. */
declare function CarbonSsoCallback(props: {
    appName: string;
    signInPath?: string;
    authPaths?: string[];
}): ReactElement;
interface CarbonSignOutProps {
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
declare function CarbonSignOut({ appName, configured, signInPath, signOutPath, beforeSignOut, supportHref, }: CarbonSignOutProps): ReactElement;

export { CarbonAccountMenuProps, CarbonClientProviders, CarbonHeaderActionsProps, CarbonHeaderProps, CarbonSignIn, CarbonSignOut, CarbonSsoCallback, NextCarbonAccountMenu, NextCarbonHeader, NextCarbonHeaderActions };
export type { CarbonSignInProps, CarbonSignOutProps };
