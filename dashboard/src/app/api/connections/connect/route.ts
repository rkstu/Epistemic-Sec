import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";

// GET /api/connections/connect?provider=github
// Browser navigates here directly. connectAccount() returns a redirect
// to Auth0's Connected Accounts flow, which then redirects to the provider.
export async function GET(request: NextRequest) {
  const provider = request.nextUrl.searchParams.get("provider");

  if (!provider) {
    return NextResponse.json({ error: "provider query param required" }, { status: 400 });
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
    // TOKEN VAULT: connectAccount() returns a redirect response.
    // The browser follows it to Auth0 → provider → back to our app.
    // Auth0 stores the tokens in Token Vault automatically.
    const response = await auth0.connectAccount({
      connection: config.connection,
      scopes: config.scopes,
      returnTo: "/",
    });

    // Debug: log the response details
    console.log("connectAccount response status:", response.status);
    console.log("connectAccount response headers:", JSON.stringify(Object.fromEntries(response.headers.entries())));

    return response;
  } catch (err) {
    // Capture full error details for debugging
    const message = err instanceof Error ? err.message : String(err);
    const errName = err instanceof Error ? err.name : "unknown";
    const stack = err instanceof Error ? err.stack?.split("\n").slice(0, 3).join(" | ") : "";
    const allProps: Record<string, unknown> = {};
    if (err && typeof err === "object") {
      for (const key of Object.getOwnPropertyNames(err)) {
        try { allProps[key] = (err as Record<string, unknown>)[key]; } catch { /* skip */ }
      }
    }
    console.error("connectAccount FULL error:", JSON.stringify({ message, name: errName, stack, props: allProps }));

    // Return JSON error instead of redirect — easier to debug
    return NextResponse.json(
      {
        error: message,
        name: errName,
        stack: stack,
        props: allProps,
        config: { connection: config.connection, scopes: config.scopes },
      },
      { status: 500 }
    );
  }
}
