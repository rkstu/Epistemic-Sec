"use client";

import { ConnectedAccount } from "@/lib/audit";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";

interface ScopeComparisonProps {
  accounts: ConnectedAccount[];
}

// Map from overly-broad scopes to their least-privilege alternatives
const SCOPE_ALTERNATIVES: Record<string, { minimal: string; label: string; savedLabel: string }> = {
  "https://www.googleapis.com/auth/drive": {
    minimal: "drive.readonly",
    label: "Full Drive access",
    savedLabel: "Read-only Drive",
  },
  "https://mail.google.com/": {
    minimal: "gmail.readonly",
    label: "Full Gmail access",
    savedLabel: "Read-only Gmail",
  },
  "https://www.googleapis.com/auth/gmail.send": {
    minimal: "gmail.readonly",
    label: "Send email as you",
    savedLabel: "Read-only Gmail",
  },
  "https://www.googleapis.com/auth/calendar": {
    minimal: "calendar.readonly",
    label: "Read/write Calendar",
    savedLabel: "Read-only Calendar",
  },
  repo: {
    minimal: "repo:status + read:user",
    label: "Full repo access",
    savedLabel: "Status + read user",
  },
  delete_repo: {
    minimal: "(remove entirely)",
    label: "Delete repositories",
    savedLabel: "No delete access",
  },
  "admin:repo_hook": {
    minimal: "read:repo_hook",
    label: "Admin webhook access",
    savedLabel: "Read-only webhooks",
  },
  "write:packages": {
    minimal: "read:packages",
    label: "Upload packages",
    savedLabel: "Read-only packages",
  },
  "chat:write": {
    minimal: "chat:write:bot",
    label: "Send messages as you",
    savedLabel: "Send as bot only",
  },
};

export function ScopeComparison({ accounts }: ScopeComparisonProps) {
  // Find all overly-broad scopes
  const comparisons: Array<{
    provider: string;
    current: string;
    currentLabel: string;
    recommended: string;
    savedLabel: string;
  }> = [];

  for (const account of accounts) {
    for (const scope of account.scopes) {
      const alt = SCOPE_ALTERNATIVES[scope];
      if (alt) {
        comparisons.push({
          provider: account.providerLabel,
          current: scope.split("/").pop()?.split(":").pop() ?? scope,
          currentLabel: alt.label,
          recommended: alt.minimal,
          savedLabel: alt.savedLabel,
        });
      }
    }
  }

  if (comparisons.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden col-span-1 lg:col-span-2">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Scope Reduction Analysis
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {comparisons.length} scope{comparisons.length !== 1 ? "s" : ""} can be reduced to least-privilege alternatives
        </p>
      </div>

      <div className="p-6">
        <div className="space-y-3">
          {comparisons.map((c, i) => (
            <div
              key={i}
              className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
            >
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500 w-16 shrink-0">
                {c.provider}
              </span>

              {/* Current (bad) */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 min-w-0">
                <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0" />
                <span className="text-xs font-medium text-red-700 dark:text-red-400 truncate">
                  {c.currentLabel}
                </span>
              </div>

              <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />

              {/* Recommended (good) */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 min-w-0">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 truncate">
                  {c.savedLabel}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 p-3 rounded-xl bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border border-violet-200 dark:border-violet-500/20">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">The Principle of Least Privilege:</strong>{" "}
            AI agents should only have the minimum scopes needed for their specific tasks.
            Reducing {comparisons.length} overly-broad scope{comparisons.length !== 1 ? "s" : ""} would
            significantly reduce your attack surface without losing functionality.
          </p>
        </div>
      </div>
    </div>
  );
}
