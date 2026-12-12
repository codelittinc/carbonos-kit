import type { ReactElement, ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { themeScript } from "@codelittinc/carbon-design-system/utils";
import { isClerkConfigured } from "../core/identity";
// Through the package, never "./client": the bundler would inline the client
// module into this server one and lose its "use client" boundary.
import { CarbonClientProviders } from "@codelittinc/carbonos-kit/next/client";

export interface CarbonAppProps {
  children: ReactNode;
  /**
   * The person's saved theme (`chrome.theme`): applied on mount when the
   * device has a different one. Null leaves the device's choice.
   */
  theme?: "light" | "dark" | null;
  /** With nothing saved on the device. Default dark, the design system's default. */
  defaultTheme?: "light" | "dark";
  lang?: string;
  className?: string;
  bodyClassName?: string;
  /** More `<head>` content: fonts, analytics snippets. */
  head?: ReactNode;
  signInPath?: string;
  /** Leave Clerk out of this tree (a page that must never load it). Default: whenever keys are set. */
  clerk?: boolean;
}

/**
 * The document every CarbonOS Next app renders from its root layout:
 * `<html>` with the saved theme applied before first paint, Clerk, and the
 * design system's providers. The header is not drawn here: a layout puts
 * `CarbonHeader` (or its own shell with `CarbonHeaderActions`) inside, from
 * `carbon.getChrome()`.
 *
 * No theme class is rendered on the server, and hydration warnings are
 * suppressed on `<html>` alone: the script sets `light` or `dark` before
 * React hydrates, so the class it finds legitimately differs from the server's.
 */
export function CarbonApp({
  children,
  theme = null,
  defaultTheme = "dark",
  lang = "en",
  className,
  bodyClassName,
  head,
  signInPath = "/sign-in",
  clerk = isClerkConfigured(),
}: CarbonAppProps): ReactElement {
  const document = (
    <html lang={lang} className={className} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript({ defaultTheme }) }} />
        {head}
      </head>
      <body className={bodyClassName}>
        <CarbonClientProviders theme={theme}>{children}</CarbonClientProviders>
      </body>
    </html>
  );
  // ClerkProvider throws without a publishable key; an unconfigured deployment
  // still has to render the page that says so.
  return clerk ? (
    <ClerkProvider signInUrl={signInPath} signUpUrl={signInPath}>
      {document}
    </ClerkProvider>
  ) : (
    document
  );
}
