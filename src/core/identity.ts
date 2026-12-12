import type { CarbonDenial } from "./access";

/**
 * Who Clerk says is signed in, on a VERIFIED primary address, lowercased.
 *
 * The address comes from Clerk's own user record, never from a header or a
 * claim a client could shape, and only when Clerk says it is verified: anyone
 * can type somebody else's email into a signup form. An unverified primary is
 * refused outright rather than falling back to another address on the account,
 * which would be a way around the check.
 */
export interface ClerkPerson {
  userId: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
}

/** The slice of Clerk's `User` this reads; both SDKs' users satisfy it. */
export interface ClerkUserLike {
  id: string;
  primaryEmailAddressId: string | null;
  emailAddresses: { id: string; emailAddress: string; verification: { status: string } | null }[];
  firstName: string | null;
  lastName: string | null;
  imageUrl?: string | null;
  hasImage?: boolean;
}

export function clerkPersonFrom(user: ClerkUserLike | null | undefined): ClerkPerson | CarbonDenial {
  if (!user) return { reason: "signed-out" };
  const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== "verified") {
    return { reason: "unverified-email", email: primary?.emailAddress ?? null };
  }
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || null;
  // Clerk serves a generated placeholder when there is no photo; the avatar's
  // initials read better than it.
  const imageUrl = user.hasImage === false ? null : (user.imageUrl ?? null);
  return { userId: user.id, email: primary.emailAddress.toLowerCase(), name, imageUrl };
}

/** Both Clerk keys present. A checkout or build with none must still boot and explain itself. */
export function isClerkConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.CLERK_SECRET_KEY && (env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || env.CLERK_PUBLISHABLE_KEY));
}
