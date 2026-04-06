"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Shield,
  ShieldOff,
  ArrowDownRight,
  RefreshCw,
  CheckCircle,
  Loader2,
  FlaskConical,
} from "lucide-react";

interface ScopePolicy {
  scope: string;
  action: "allow" | "block" | "downgrade";
  downgradeTarget?: string;
  reason?: string;
}

interface PolicyDecision {
  originalScopes: string[];
  approvedScopes: string[];
  blockedScopes: string[];
  downgradedScopes: Array<{ from: string; to: string }>;
  allowed: boolean;
  summary: string;
}

interface PolicyEditorProps {
  isDemo?: boolean;
  userScopes?: string[];
}

function shortenScope(scope: string): string {
  if (scope.includes("googleapis.com/auth/")) {
    return scope.split("/auth/").pop() ?? scope;
  }
  if (scope.includes("mail.google.com")) return "mail.google.com (full)";
  return scope;
}

function ActionBadge({ action }: { action: ScopePolicy["action"] }) {
  if (action === "allow") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
        <Shield className="w-3 h-3" />
        Allow
      </span>
    );
  }
  if (action === "block") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-100 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20">
        <ShieldOff className="w-3 h-3" />
        Block
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20">
      <ArrowDownRight className="w-3 h-3" />
      Downgrade
    </span>
  );
}

// Demo policies for when no real auth
const DEMO_POLICIES: ScopePolicy[] = [
  { scope: "delete_repo", action: "block", reason: "Repository deletion is irreversible." },
  { scope: "admin:org", action: "block", reason: "Full org admin access is never needed by an agent." },
  { scope: "admin", action: "block", reason: "Full Slack workspace admin. Agents don't need this." },
  { scope: "repo", action: "downgrade", downgradeTarget: "repo:status", reason: "Full repo access downgraded to read-only status checks." },
  { scope: "https://www.googleapis.com/auth/drive", action: "downgrade", downgradeTarget: "https://www.googleapis.com/auth/drive.readonly", reason: "Full Drive access downgraded to read-only." },
  { scope: "https://mail.google.com/", action: "downgrade", downgradeTarget: "https://www.googleapis.com/auth/gmail.readonly", reason: "Full Gmail access downgraded to read-only." },
  { scope: "https://www.googleapis.com/auth/gmail.send", action: "downgrade", downgradeTarget: "https://www.googleapis.com/auth/gmail.readonly", reason: "Send access downgraded to read-only." },
  { scope: "admin:repo_hook", action: "downgrade", downgradeTarget: "read:repo_hook", reason: "Webhook admin downgraded to read-only." },
  { scope: "chat:write", action: "downgrade", downgradeTarget: "chat:write:bot", reason: "User-impersonation messaging downgraded to bot messaging." },
  { scope: "read:user", action: "allow" },
  { scope: "repo:status", action: "allow" },
  { scope: "openid", action: "allow" },
  { scope: "email", action: "allow" },
  { scope: "profile", action: "allow" },
  { scope: "https://www.googleapis.com/auth/gmail.readonly", action: "allow" },
  { scope: "https://www.googleapis.com/auth/drive.readonly", action: "allow" },
  { scope: "https://www.googleapis.com/auth/calendar.readonly", action: "allow" },
  { scope: "channels:read", action: "allow" },
  { scope: "users:read", action: "allow" },
  { scope: "identity.basic", action: "allow" },
];

export function PolicyEditor({ isDemo, userScopes }: PolicyEditorProps) {
  const [policies, setPolicies] = useState<ScopePolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<PolicyDecision | null>(null);
  const [testing, setTesting] = useState(false);
  const [filter, setFilter] = useState<"all" | "block" | "downgrade" | "allow">("all");

  const hasScopes = !isDemo && userScopes && userScopes.length > 0;

  const fetchPolicies = useCallback(async () => {
    if (isDemo) {
      setPolicies(DEMO_POLICIES);
      setLoading(false);
      return;
    }
    // Auth users without connected accounts: no policies to show
    if (!userScopes || userScopes.length === 0) {
      setPolicies([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/policies");
      if (res.ok) {
        const data = await res.json();
        const all: ScopePolicy[] = data.policies ?? [];
        // Only show policies relevant to the user's actual scopes
        const scopeSet = new Set(userScopes.map(s => s.toLowerCase()));
        const relevant = all.filter(p => {
          const ps = p.scope.toLowerCase();
          // Match if the scope or a fragment of it matches a user scope
          return scopeSet.has(ps) || userScopes.some(us => us.toLowerCase().includes(ps) || ps.includes(us.toLowerCase()));
        });
        setPolicies(relevant);
      }
    } finally {
      setLoading(false);
    }
  }, [isDemo, userScopes]);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const handleToggle = async (scope: string, currentAction: string) => {
    // Cycle: allow → downgrade → block → allow
    const cycle: Record<string, ScopePolicy["action"]> = {
      allow: "downgrade",
      downgrade: "block",
      block: "allow",
    };
    const newAction = cycle[currentAction] ?? "allow";

    if (isDemo) {
      setPolicies((prev) =>
        prev.map((p) => (p.scope === scope ? { ...p, action: newAction } : p))
      );
      return;
    }

    setUpdating(scope);
    try {
      const existingPolicy = policies.find((p) => p.scope === scope);
      await fetch("/api/policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          action: newAction,
          downgradeTarget: existingPolicy?.downgradeTarget,
        }),
      });
      await fetchPolicies();
    } finally {
      setUpdating(null);
    }
  };

  const handleTest = async () => {
    // Test policy against a set of dangerous scopes
    const testScopes = [
      "repo",
      "delete_repo",
      "https://www.googleapis.com/auth/drive",
      "read:user",
      "chat:write",
      "admin:org",
    ];

    if (isDemo) {
      // Simulate enforcement locally
      const approved: string[] = [];
      const blocked: string[] = [];
      const downgraded: Array<{ from: string; to: string }> = [];
      for (const scope of testScopes) {
        const policy = policies.find((p) => p.scope === scope);
        if (!policy || policy.action === "allow") {
          approved.push(scope);
        } else if (policy.action === "block") {
          blocked.push(scope);
        } else if (policy.action === "downgrade" && policy.downgradeTarget) {
          approved.push(policy.downgradeTarget);
          downgraded.push({ from: scope, to: policy.downgradeTarget });
        }
      }
      setTestResult({
        originalScopes: testScopes,
        approvedScopes: approved,
        blockedScopes: blocked,
        downgradedScopes: downgraded,
        allowed: blocked.length === 0,
        summary: blocked.length > 0
          ? `Blocked ${blocked.length}, downgraded ${downgraded.length}`
          : `All approved (${downgraded.length} downgraded)`,
      });
      return;
    }

    setTesting(true);
    try {
      const res = await fetch("/api/policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", scopes: testScopes }),
      });
      if (res.ok) {
        const data = await res.json();
        setTestResult(data.decision);
      }
    } finally {
      setTesting(false);
    }
  };

  const filtered =
    filter === "all" ? policies : policies.filter((p) => p.action === filter);

  const counts = {
    all: policies.length,
    block: policies.filter((p) => p.action === "block").length,
    downgrade: policies.filter((p) => p.action === "downgrade").length,
    allow: policies.filter((p) => p.action === "allow").length,
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm p-6">
        <div className="h-5 w-40 rounded bg-slate-100 dark:bg-white/10 animate-pulse mb-4" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-white/10 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  // Auth users without connected accounts: show empty state
  if (!isDemo && (!userScopes || userScopes.length === 0)) {
    return (
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Scope Policy Engine</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Define what agents can and cannot do — enforced at the Token Vault layer
          </p>
        </div>
        <div className="p-10 text-center">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
            <Shield className="w-5 h-5 text-slate-400 dark:text-slate-500" />
          </div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">No scopes to manage yet</h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
            Connect a service (like GitHub) from the Overview tab. Security rules will automatically appear here for each scope your agent can access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Scope Policy Engine
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {hasScopes
                  ? `Showing ${policies.length} rules matching your ${userScopes!.length} connected scope${userScopes!.length !== 1 ? "s" : ""}`
                  : "Define what agents can and cannot do — enforced at the Token Vault layer"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleTest}
                disabled={testing}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-violet-700 dark:text-violet-400 border border-violet-200 dark:border-violet-500/30 rounded-lg hover:bg-violet-50 dark:hover:bg-violet-500/10 transition-colors"
              >
                {testing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FlaskConical className="w-4 h-4" />
                )}
                Test Policies
              </button>
            </div>
          </div>
        </div>

        {/* Stats bar */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 flex items-center gap-4 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            {counts.all} scopes configured:
          </span>
          <span className="text-red-600 dark:text-red-400 font-medium">{counts.block} blocked</span>
          <span className="text-amber-600 dark:text-amber-400 font-medium">{counts.downgrade} downgraded</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">{counts.allow} allowed</span>
        </div>

        {/* Filter */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/10 rounded-lg p-1 w-fit">
            {(["all", "block", "downgrade", "allow"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors capitalize ${
                  filter === f
                    ? "bg-white dark:bg-white/20 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                {f} ({counts[f]})
              </button>
            ))}
          </div>
        </div>

        {/* Policy list */}
        <div className="divide-y divide-slate-100 dark:divide-white/5">
          {filtered.map((policy) => (
            <div
              key={policy.scope}
              className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono text-slate-800 dark:text-slate-200 truncate">
                    {shortenScope(policy.scope)}
                  </span>
                  {policy.downgradeTarget && policy.action === "downgrade" && (
                    <span className="text-xs text-slate-400 dark:text-slate-500 flex items-center gap-1">
                      → <span className="font-mono">{shortenScope(policy.downgradeTarget)}</span>
                    </span>
                  )}
                </div>
                {policy.reason && (
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                    {policy.reason}
                  </p>
                )}
              </div>

              <button
                onClick={() => handleToggle(policy.scope, policy.action)}
                disabled={updating === policy.scope}
                className="shrink-0"
              >
                {updating === policy.scope ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                ) : (
                  <ActionBadge action={policy.action} />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Test result */}
      {testResult && (
        <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden tab-content">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-violet-500" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Policy Test Result
              </h3>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Tested against: {testResult.originalScopes.map(shortenScope).join(", ")}
            </p>
          </div>

          <div className="p-6 space-y-3">
            {/* Blocked */}
            {testResult.blockedScopes.length > 0 && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20">
                <div className="flex items-center gap-2 mb-1">
                  <ShieldOff className="w-4 h-4 text-red-500" />
                  <span className="text-sm font-medium text-red-700 dark:text-red-400">
                    Blocked ({testResult.blockedScopes.length})
                  </span>
                </div>
                <p className="text-xs text-red-600 dark:text-red-400 font-mono">
                  {testResult.blockedScopes.map(shortenScope).join(", ")}
                </p>
              </div>
            )}

            {/* Downgraded */}
            {testResult.downgradedScopes.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20">
                <div className="flex items-center gap-2 mb-1">
                  <ArrowDownRight className="w-4 h-4 text-amber-500" />
                  <span className="text-sm font-medium text-amber-700 dark:text-amber-400">
                    Downgraded ({testResult.downgradedScopes.length})
                  </span>
                </div>
                <div className="space-y-1">
                  {testResult.downgradedScopes.map((d) => (
                    <p key={d.from} className="text-xs text-amber-600 dark:text-amber-400 font-mono">
                      {shortenScope(d.from)} → {shortenScope(d.to)}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Approved */}
            {testResult.approvedScopes.length > 0 && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20">
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle className="w-4 h-4 text-emerald-500" />
                  <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    Approved ({testResult.approvedScopes.length})
                  </span>
                </div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                  {testResult.approvedScopes.map(shortenScope).join(", ")}
                </p>
              </div>
            )}

            {/* Summary */}
            <div className="pt-2 text-sm text-slate-600 dark:text-slate-300">
              <strong>Verdict:</strong> {testResult.summary}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
