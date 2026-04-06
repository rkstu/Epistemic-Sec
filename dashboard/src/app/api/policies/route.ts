import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { isDemoMode } from "@/lib/demoSession";
import {
  getPolicies,
  updatePolicy,
  resetPolicies,
  enforcePolicy,
  PolicyAction,
} from "@/lib/policyEngine";

// GET /api/policies — list all scope policies
export async function GET() {
  if (await isDemoMode()) {
    return NextResponse.json({ policies: getPolicies() });
  }
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ policies: getPolicies() });
}

// PUT /api/policies — update a single scope policy
export async function PUT(request: NextRequest) {
  if (await isDemoMode()) {
    const body = await request.json().catch(() => ({}));
    const { scope, action, downgradeTarget } = body as { scope?: string; action?: PolicyAction; downgradeTarget?: string };
    if (scope && action) updatePolicy(scope, action, downgradeTarget);
    return NextResponse.json({ success: true, policies: getPolicies() });
  }
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const { scope, action, downgradeTarget } = body as {
    scope?: string;
    action?: PolicyAction;
    downgradeTarget?: string;
  };

  if (!scope || !action) {
    return NextResponse.json(
      { error: "scope and action are required" },
      { status: 400 }
    );
  }

  if (!["allow", "block", "downgrade"].includes(action)) {
    return NextResponse.json(
      { error: "action must be allow, block, or downgrade" },
      { status: 400 }
    );
  }

  updatePolicy(scope, action, downgradeTarget);

  return NextResponse.json({ success: true, policies: getPolicies() });
}

// POST /api/policies — special actions (reset, test)
export async function POST(request: NextRequest) {
  const demo = await isDemoMode();
  if (!demo) {
    const session = await auth0.getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const body = await request.json().catch(() => ({}));
  const { action, scopes } = body as {
    action?: string;
    scopes?: string[];
  };

  if (action === "reset") {
    resetPolicies();
    return NextResponse.json({ success: true, policies: getPolicies() });
  }

  if (action === "test" && scopes) {
    // Test enforcement without making a real API call
    const decision = enforcePolicy(scopes);
    return NextResponse.json({ decision });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
