import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { isDemoMode } from "@/lib/demoSession";

// Per-user scan results storage. Keyed by Auth0 user.sub.
// Only the latest upload is kept per user (overwrites previous).
const userScanResults = new Map<string, { data: unknown; uploadedAt: string }>();

// GET /api/scan-results — return the signed-in user's latest scan results
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json({ source: "demo", data: null });
  }

  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stored = userScanResults.get(session.user.sub);
  if (!stored) {
    return NextResponse.json({ source: "none", data: null });
  }

  return NextResponse.json({
    source: "upload",
    uploadedAt: stored.uploadedAt,
    data: stored.data,
  });
}

// POST /api/scan-results — upload scan results (overwrites previous)
export async function POST(request: NextRequest) {
  if (await isDemoMode()) {
    return NextResponse.json(
      { error: "Cannot upload scan results in demo mode" },
      { status: 400 }
    );
  }

  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  // Basic validation: expect an object with before/after/comparison keys
  if (
    !body ||
    typeof body !== "object" ||
    !("before" in body) ||
    !("after" in body) ||
    !("comparison" in body)
  ) {
    return NextResponse.json(
      {
        error: "Invalid scan results format. Expected { before, after, comparison }.",
      },
      { status: 400 }
    );
  }

  userScanResults.set(session.user.sub, {
    data: body,
    uploadedAt: new Date().toISOString(),
  });

  return NextResponse.json({
    success: true,
    message: "Scan results uploaded. View them in the Attack Simulation tab.",
    uploadedAt: new Date().toISOString(),
  });
}

// DELETE /api/scan-results — clear stored results
export async function DELETE() {
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  userScanResults.delete(session.user.sub);
  return NextResponse.json({ success: true, message: "Scan results cleared." });
}
