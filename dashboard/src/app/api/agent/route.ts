import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { enforcePolicy } from "@/lib/policyEngine";
import { isDemoMode } from "@/lib/demoSession";

// Activity log stored in memory (per-server instance).
// In production you'd persist this, but for the hackathon demo this works.
const activityLog: ActivityEntry[] = [];

interface ActivityEntry {
  id: string;
  timestamp: string;
  provider: string;
  providerLabel: string;
  action: string;
  scopes: string[];
  status: "success" | "blocked" | "error";
  agentName: string;
  details?: string;
}

// GET /api/agent — return the real activity log
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json({ activity: [] });
  }
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ activity: activityLog });
}

// POST /api/agent — run a real AI agent action via Token Vault
// TOKEN VAULT INTEGRATION: This is the core demo. We use
// auth0.getAccessTokenForConnection() to perform an RFC 8693 Token Exchange,
// converting the user's session into a provider-specific access token.
// Then we use that token to make a REAL API call to GitHub or Google.
export async function POST(request: NextRequest) {
  if (await isDemoMode()) {
    const body = await request.json().catch(() => ({}));
    const { action } = body as { action?: string };
    return NextResponse.json({
      success: true,
      blocked: action === "simulate-blocked",
      activity: {
        id: `demo-${Date.now()}`,
        timestamp: new Date().toISOString(),
        provider: "github",
        providerLabel: "GitHub",
        action: action ?? "demo",
        scopes: ["read:user"],
        status: action === "simulate-blocked" ? "blocked" : "success",
        agentName: "Demo Agent",
        details: action === "simulate-blocked"
          ? "POLICY ENGINE BLOCKED: delete_repo denied"
          : `Demo: ${action} completed successfully`,
      },
    });
  }
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const { action } = body as { action?: string };

  if (!action) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  try {
    switch (action) {
      case "github-repos": {
        // POLICY ENGINE: Check requested scopes against user-defined policies
        const repoScopes = ["read:user", "repo:status"];
        const repoDecision = enforcePolicy(repoScopes);
        if (!repoDecision.allowed) {
          const entry = logActivity("github", "GitHub", "List user repositories", repoScopes, "blocked", "Code Review Bot", `POLICY BLOCKED: ${repoDecision.summary}`);
          return NextResponse.json({ success: false, blocked: true, decision: repoDecision, activity: entry });
        }

        // TOKEN VAULT: Exchange session token for GitHub access token
        const { token } = await auth0.getAccessTokenForConnection({
          connection: "github",
        });

        // Use the real token to call GitHub API
        const res = await fetch("https://api.github.com/user/repos?sort=updated&per_page=5", {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "EpistemicSec-Demo",
          },
        });

        if (!res.ok) {
          const errText = await res.text();
          const entry = logActivity("github", "GitHub", "List user repositories", ["repo:status", "read:user"], "error", "Code Review Bot", `GitHub API error: ${res.status}`);
          return NextResponse.json({ success: false, error: errText, activity: entry });
        }

        const repos = await res.json() as Array<{ full_name: string; description: string | null; stargazers_count: number }>;
        const repoNames = repos.map((r) => r.full_name).join(", ");

        const entry = logActivity("github", "GitHub", "List user repositories", ["read:user", "repo:status"], "success", "Code Review Bot", `Retrieved ${repos.length} repos: ${repoNames}`);

        return NextResponse.json({ success: true, data: { repos: repos.length, names: repoNames }, activity: entry });
      }

      case "github-profile": {
        const { token } = await auth0.getAccessTokenForConnection({
          connection: "github",
        });

        const res = await fetch("https://api.github.com/user", {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "EpistemicSec-Demo",
          },
        });

        if (!res.ok) {
          const entry = logActivity("github", "GitHub", "Read user profile", ["read:user"], "error", "Code Review Bot", `GitHub API error: ${res.status}`);
          return NextResponse.json({ success: false, activity: entry });
        }

        const user = await res.json() as { login: string; public_repos: number; followers: number };

        const entry = logActivity("github", "GitHub", "Read user profile", ["read:user"], "success", "Code Review Bot", `User: ${user.login}, ${user.public_repos} public repos, ${user.followers} followers`);

        return NextResponse.json({ success: true, data: user, activity: entry });
      }

      case "google-profile": {
        const { token } = await auth0.getAccessTokenForConnection({
          connection: "google-oauth2",
        });

        const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          const entry = logActivity("google-oauth2", "Google", "Read user profile", ["openid", "email", "profile"], "error", "Email Summarizer", `Google API error: ${res.status}`);
          return NextResponse.json({ success: false, activity: entry });
        }

        const profile = await res.json() as { email: string; name: string };

        const entry = logActivity("google-oauth2", "Google", "Read user profile", ["openid", "email", "profile"], "success", "Email Summarizer", `Profile: ${profile.name} (${profile.email})`);

        return NextResponse.json({ success: true, data: profile, activity: entry });
      }

      case "simulate-blocked": {
        // POLICY ENGINE: An agent tries to use delete_repo — check against policies
        const dangerousScopes = ["delete_repo", "repo", "admin:org"];
        const decision = enforcePolicy(dangerousScopes);

        const details = decision.blockedScopes.length > 0
          ? `POLICY ENGINE BLOCKED: ${decision.blockedScopes.join(", ")} denied. ${decision.downgradedScopes.map((d) => `${d.from}→${d.to}`).join(", ") || ""}`
          : `Policy allowed all scopes (${decision.summary})`;

        const entry = logActivity("github", "GitHub", "Attempted: delete repository + admin access", dangerousScopes, decision.blockedScopes.length > 0 ? "blocked" : "success", "Rogue Agent", details);

        return NextResponse.json({ success: true, blocked: decision.blockedScopes.length > 0, decision, activity: entry });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    // Provide actionable guidance
    let guidance = `Token Vault error: ${message}`;
    if (message.includes("refresh_token") || message.includes("exchange")) {
      guidance = `Token Vault token exchange failed. This usually means: (1) No Connected Account linked yet — use the Connect button on the Overview tab first, or (2) 'refresh_token' grant type not enabled in Auth0 Application settings. Raw: ${message}`;
    }

    const entry = logActivity(
      action.includes("google") ? "google-oauth2" : "github",
      action.includes("google") ? "Google" : "GitHub",
      action, [], "error", "Agent", guidance
    );

    return NextResponse.json({ success: false, error: guidance, activity: entry }, { status: 500 });
  }
}

function logActivity(
  provider: string,
  providerLabel: string,
  action: string,
  scopes: string[],
  status: ActivityEntry["status"],
  agentName: string,
  details: string
): ActivityEntry {
  const entry: ActivityEntry = {
    id: `real-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    provider,
    providerLabel,
    action,
    scopes,
    status,
    agentName,
    details,
  };

  // Prepend to log (newest first)
  activityLog.unshift(entry);

  // Keep only last 50 entries
  if (activityLog.length > 50) activityLog.length = 50;

  return entry;
}
