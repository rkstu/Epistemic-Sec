import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { runSecurityAudit, ConnectedAccount } from "@/lib/audit";
import { isDemoMode } from "@/lib/demoSession";
import { DEMO_ACCOUNTS } from "@/lib/demoData";

// GET /api/audit — run security audit on connected accounts
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json(runSecurityAudit(DEMO_ACCOUNTS));
  }

  const session = await auth0.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connectionTokenSets = session.connectionTokenSets ?? [];

  const accounts: ConnectedAccount[] = connectionTokenSets.map((cts) => {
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
    };
  });

  const result = runSecurityAudit(accounts);

  return NextResponse.json(result);
}

function getProviderLabel(provider: string): string {
  const map: Record<string, string> = {
    "google-oauth2": "Google",
    github: "GitHub",
    slack: "Slack",
  };
  return map[provider] ?? provider;
}
