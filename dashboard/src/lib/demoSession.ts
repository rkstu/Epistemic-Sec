import { cookies } from "next/headers";
import { auth0 } from "./auth0";

/**
 * Check if the current request is in demo mode.
 * Uses the cookie set by the proxy when ?demo=true is visited.
 *
 * IMPORTANT: Returns false if a real Auth0 session exists, even if the
 * demo cookie is set. This prevents demo data from leaking to authenticated
 * users who previously visited /?demo=true.
 */
export async function isDemoMode(): Promise<boolean> {
  const cookieStore = await cookies();
  if (cookieStore.get("epistemic-demo")?.value !== "true") {
    return false;
  }
  // Demo cookie exists — but if user has a real session, prefer real data
  try {
    const session = await auth0.getSession();
    if (session) {
      // Clean up stale demo cookie
      cookieStore.delete("epistemic-demo");
      return false;
    }
  } catch {
    // auth0.getSession() may throw if no auth config — that's fine, we're in demo mode
  }
  return true;
}
