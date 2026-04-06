import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { isDemoMode } from "@/lib/demoSession";
import { DEMO_ACTIVITY } from "@/lib/demoData";

// GET /api/activity — get agent activity log
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json({ activity: DEMO_ACTIVITY });
  }

  const session = await auth0.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Authenticated users see only real activity from /api/agent (in-memory log).
  // This endpoint returns empty — real activity comes from the agent runner.
  return NextResponse.json({ activity: [] });
}
