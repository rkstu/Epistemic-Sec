import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { isDemoMode } from "@/lib/demoSession";

// GET /api/token-vault — demonstrate Token Vault session data
// This endpoint shows the raw Token Vault connection data from the session,
// proving real Token Vault integration. The audit engine builds on top of this.
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json({
      userId: "demo|12345",
      email: "alex@example.com",
      connectionCount: 3,
      tokenVaultConnections: [
        { connection: "google-oauth2", scope: "openid email profile https://www.googleapis.com/auth/gmail.readonly", expiresAt: Math.floor(Date.now() / 1000) + 3600, hasAccessToken: true, tokenType: "Bearer" },
        { connection: "github", scope: "read:user user:email repo:status", expiresAt: Math.floor(Date.now() / 1000) + 3600, hasAccessToken: true, tokenType: "Bearer" },
        { connection: "slack", scope: "channels:read chat:write", expiresAt: Math.floor(Date.now() / 1000) + 3600, hasAccessToken: true, tokenType: "Bearer" },
      ],
      _note: "Demo mode — simulated Token Vault data",
    });
  }

  const session = await auth0.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connectionTokenSets = session.connectionTokenSets ?? [];

  // Extract Token Vault metadata (without exposing actual tokens)
  const tokenVaultData = connectionTokenSets.map((cts) => ({
    connection: cts.connection,
    scope: cts.scope,
    expiresAt: cts.expiresAt,
    hasAccessToken: !!cts.accessToken,
    tokenType: cts.tokenType,
  }));

  // Diagnostic: show session structure for debugging
  const sessionKeys = Object.keys(session);
  const userKeys = session.user ? Object.keys(session.user) : [];
  const tokenSet = session.tokenSet ?? {};
  const tokenSetKeys = Object.keys(tokenSet);

  return NextResponse.json({
    userId: session.user.sub,
    email: session.user.email,
    name: session.user.name,
    picture: session.user.picture,
    connectionCount: connectionTokenSets.length,
    tokenVaultConnections: tokenVaultData,
    _diagnostic: {
      sessionKeys,
      userKeys,
      userSub: session.user.sub,
      tokenSet: {
        keys: tokenSetKeys,
        hasRefreshToken: !!tokenSet.refreshToken,
        hasAccessToken: !!tokenSet.accessToken,
        scope: tokenSet.scope,
        requestedScope: tokenSet.requestedScope,
        expiresAt: tokenSet.expiresAt,
        audience: tokenSet.audience,
        refreshTokenPreview: tokenSet.refreshToken ? `${String(tokenSet.refreshToken).slice(0, 12)}...` : null,
        accessTokenPreview: tokenSet.accessToken ? `${String(tokenSet.accessToken).slice(0, 12)}...` : null,
      },
      connectionTokenSetCount: connectionTokenSets.length,
      accessTokensCount: (session.accessTokens as unknown[])?.length ?? 0,
    },
    _note: "This data comes from Auth0 Token Vault's connectionTokenSets in the session.",
  });
}
