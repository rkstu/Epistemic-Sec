import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { ConnectedAccount } from "@/lib/audit";
import { isDemoMode } from "@/lib/demoSession";
import { DEMO_ACCOUNTS } from "@/lib/demoData";
import { isRevoked } from "./[id]/route";

// GET /api/connections — list connected accounts from session
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json({ accounts: DEMO_ACCOUNTS });
  }

  const session = await auth0.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connectionTokenSets = session.connectionTokenSets ?? [];
  const userId = session.user.sub;

  const accounts: ConnectedAccount[] = connectionTokenSets
    .filter((cts) => !isRevoked(userId, cts.connection as string))
    .map((cts) => {
      const provider = cts.connection as string;
      const scopes = (cts.scope ?? "").split(" ").filter(Boolean);

      return {
        id: `${provider}-${session.user.sub}`,
        provider,
        providerLabel: getProviderLabel(provider),
        email: session.user.email,
        connectedAt: new Date(
          typeof cts.expiresAt === "number" ? (cts.expiresAt - 3600) * 1000 : Date.now()
        ).toISOString(),
        scopes,
        lastUsed: new Date().toISOString(),
      };
    });

  return NextResponse.json({ accounts });
}

// POST /api/connections — initiate connection to a provider via Token Vault
// TOKEN VAULT INTEGRATION: Uses auth0.connectAccount() to trigger the
// Connected Accounts OAuth flow. Token Vault handles the redirect, consent,
// token storage, and refresh — we just specify which connection and scopes.
export async function POST(request: NextRequest) {
  if (await isDemoMode()) {
    return NextResponse.json({ success: true, message: "Demo mode — connection simulated" });
  }

  const session = await auth0.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const { provider } = body as { provider?: string };

  if (!provider) {
    return NextResponse.json({ error: "provider is required" }, { status: 400 });
  }

  const connectionMap: Record<string, { connection: string; scopes: string[] }> = {
    google: {
      connection: "google-oauth2",
      scopes: [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/calendar.readonly",
        "https://www.googleapis.com/auth/drive.readonly",
      ],
    },
    github: {
      connection: "github",
      scopes: ["read:user", "user:email", "repo:status", "public_repo"],
    },
  };

  const config = connectionMap[provider.toLowerCase()];
  if (!config) {
    return NextResponse.json({ error: "Unknown provider" }, { status: 400 });
  }

  try {
    // TOKEN VAULT: connectAccount() initiates the Connected Accounts flow.
    // Auth0 handles the OAuth redirect, consent, token storage, and refresh.
    // The resulting tokens are available via session.connectionTokenSets.
    const connectResponse = await auth0.connectAccount({
      connection: config.connection,
      scopes: config.scopes,
      returnTo: "/",
    });

    return connectResponse;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    const errName = err instanceof Error ? err.name : undefined;
    // Capture all error properties
    const errDetails: Record<string, unknown> = {};
    if (err && typeof err === "object") {
      for (const key of Object.getOwnPropertyNames(err)) {
        try { errDetails[key] = (err as Record<string, unknown>)[key]; } catch { /* skip */ }
      }
    }
    console.error("connectAccount error:", JSON.stringify(errDetails));

    return NextResponse.json(
      {
        error: "An unexpected error occurred while trying to initiate the connect account flow.",
        _debug: {
          message,
          name: errName,
          stack: stack?.split("\n").slice(0, 5),
          details: errDetails,
        },
      },
      { status: 500 }
    );
  }
}

function getProviderLabel(provider: string): string {
  const map: Record<string, string> = {
    "google-oauth2": "Google",
    github: "GitHub",
    slack: "Slack",
    microsoft: "Microsoft",
    linkedin: "LinkedIn",
  };
  return map[provider] ?? provider;
}
