import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { isDemoMode } from "@/lib/demoSession";

// In-memory set of revoked connections per user (persists until server restart).
// In production you'd store this in a database.
const revokedConnections = new Map<string, Set<string>>();

export function isRevoked(userId: string, connection: string): boolean {
  return revokedConnections.get(userId)?.has(connection) ?? false;
}

// DELETE /api/connections/[id] — revoke a connection
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (await isDemoMode()) {
    const { id } = await params;
    return NextResponse.json({ success: true, message: `Demo: ${id} disconnected` });
  }

  const session = await auth0.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  // The id format is "{connection}-{userId}" e.g. "github-auth0|123"
  const knownConnections = ["google-oauth2", "github", "slack", "microsoft", "linkedin"];
  const connection = knownConnections.find((c) => id.startsWith(c));

  if (!connection) {
    return NextResponse.json({ error: "Connection not found" }, { status: 404 });
  }

  const userId = session.user.sub;

  // Mark this connection as revoked in memory.
  // The /api/connections GET endpoint filters these out, so the UI
  // immediately reflects the disconnect. The Token Vault tokens will
  // expire naturally (short-lived by design). On next login the
  // connectionTokenSets won't include revoked connections.
  if (!revokedConnections.has(userId)) {
    revokedConnections.set(userId, new Set());
  }
  revokedConnections.get(userId)!.add(connection);

  return NextResponse.json({
    success: true,
    message: `${connection} disconnected. Token Vault tokens will expire shortly.`,
  });
}
