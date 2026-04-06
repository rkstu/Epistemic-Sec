"use client";

import { ConnectedAccount } from "@/lib/audit";
import { CheckCircle, AlertTriangle, XOctagon } from "lucide-react";

interface PermissionMatrixProps {
  accounts: ConnectedAccount[];
}

// Risk classification for scope fragments
const SCOPE_RISK_MAP: Record<string, "critical" | "high" | "medium" | "low"> = {
  "delete_repo": "critical",
  "admin:repo_hook": "critical",
  "admin:org": "critical",
  "admin": "critical",
  "drive": "high",
  "gmail.send": "high",
  "chat:write": "high",
  "write:packages": "high",
  "calendar": "medium",
  "public_repo": "medium",
  "users:read": "low",
  "channels:read": "low",
  "gmail.readonly": "low",
  "calendar.readonly": "low",
  "drive.readonly": "low",
  "repo:status": "low",
  "read:user": "low",
  "identity.basic": "low",
};

function getScopeRisk(cap: string): "critical" | "high" | "medium" | "low" {
  return SCOPE_RISK_MAP[cap] ?? "medium";
}

// Map a scope fragment to a display capability name
function scopeToCapability(scope: string): string {
  const s = scope.toLowerCase();
  if (s.includes("gmail.readonly")) return "gmail.readonly";
  if (s.includes("gmail.send")) return "gmail.send";
  if (s.includes("gmail")) return "gmail";
  if (s.includes("calendar.readonly")) return "calendar.readonly";
  if (s.includes("calendar")) return "calendar";
  if (s.includes("drive.readonly")) return "drive.readonly";
  if (s.includes("drive.file")) return "drive.file";
  if (s.includes("drive")) return "drive";
  if (s.includes("repo:status")) return "repo:status";
  if (s.includes("public_repo")) return "public_repo";
  if (s.includes("delete_repo")) return "delete_repo";
  if (s.includes("read:user")) return "read:user";
  if (s.includes("admin:repo_hook")) return "admin:repo_hook";
  if (s.includes("write:packages")) return "write:packages";
  if (s.includes("channels:read")) return "channels:read";
  if (s.includes("chat:write")) return "chat:write";
  if (s.includes("users:read")) return "users:read";
  return s.split("/").pop()?.split(":").pop() ?? s;
}

function RiskBadge({ risk }: { risk: "critical" | "high" | "medium" | "low" }) {
  const styles = {
    critical: "bg-red-50 text-red-700 border-red-100 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20",
    high: "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    medium: "bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
    low: "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
  };
  return (
    <span className={`inline-block text-[10px] px-1.5 py-0.5 rounded border font-medium ${styles[risk]}`}>
      {risk}
    </span>
  );
}

export function PermissionMatrix({ accounts }: PermissionMatrixProps) {
  if (accounts.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Permissions</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            OAuth scopes granted to your connected services
          </p>
        </div>
        <div className="p-10 text-center text-slate-400 dark:text-slate-500 text-sm">
          Connect accounts to see your permissions
        </div>
      </div>
    );
  }

  // Build scope list directly from the user's connected accounts
  const scopesByProvider: { provider: string; scopes: { cap: string; risk: "critical" | "high" | "medium" | "low" }[] }[] = [];
  for (const account of accounts) {
    const scopes = account.scopes.map(s => {
      const cap = scopeToCapability(s);
      return { cap, risk: getScopeRisk(cap) };
    });
    // Sort: critical first, then high, medium, low
    const riskOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    scopes.sort((a, b) => riskOrder[a.risk] - riskOrder[b.risk]);
    scopesByProvider.push({ provider: account.providerLabel ?? account.provider, scopes });
  }

  // Count risk levels across all accounts
  const riskCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const { scopes } of scopesByProvider) {
    for (const s of scopes) {
      riskCounts[s.risk]++;
    }
  }
  const totalScopes = Object.values(riskCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Permissions</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {totalScopes} OAuth scope{totalScopes !== 1 ? "s" : ""} across {accounts.length} service{accounts.length !== 1 ? "s" : ""} — color-coded by risk
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <XOctagon className="w-3.5 h-3.5 text-red-500" />
              <span className="text-xs text-slate-500 dark:text-slate-400">Critical ({riskCounts.critical})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-xs text-slate-500 dark:text-slate-400">High ({riskCounts.high})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-xs text-slate-500 dark:text-slate-400">Low/Med ({riskCounts.low + riskCounts.medium})</span>
            </div>
          </div>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/5">
        {scopesByProvider.map(({ provider, scopes }) => (
          <div key={provider} className="px-6 py-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
              {provider} — {scopes.length} scope{scopes.length !== 1 ? "s" : ""}
            </div>
            <div className="flex flex-wrap gap-2">
              {scopes.map(({ cap, risk }) => (
                <div key={cap} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-white dark:bg-white/5 border-slate-200 dark:border-white/10">
                  {risk === "critical" ? (
                    <XOctagon className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  ) : risk === "high" ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  ) : (
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  )}
                  <span className="text-xs font-mono text-slate-700 dark:text-slate-300">{cap}</span>
                  <RiskBadge risk={risk} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
