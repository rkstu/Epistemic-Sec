"use client";

import { useState } from "react";
import { Play, Loader2, CheckCircle, XCircle, ShieldAlert, Zap } from "lucide-react";

interface AgentRunnerProps {
  onActivityUpdate?: () => void;
  isDemo?: boolean;
}

interface AgentAction {
  id: string;
  label: string;
  description: string;
  icon: "github" | "google" | "blocked";
  action: string;
  live?: boolean;
}

const ACTIONS: AgentAction[] = [
  {
    id: "github-repos",
    label: "List GitHub Repos",
    description: "Agent reads your repositories via Token Vault token exchange (RFC 8693)",
    icon: "github",
    action: "github-repos",
    live: true,
  },
  {
    id: "github-profile",
    label: "Read GitHub Profile",
    description: "Agent fetches your profile via Token Vault token exchange",
    icon: "github",
    action: "github-profile",
    live: true,
  },
  {
    id: "simulate-blocked",
    label: "Simulate Blocked Request",
    description: "Agent tries delete_repo + admin:org — Policy Engine blocks dangerous scopes",
    icon: "blocked",
    action: "simulate-blocked",
    live: true,
  },
  {
    id: "google-profile",
    label: "Read Google Profile",
    description: "Connect Google account first to enable this action",
    icon: "google",
    action: "google-profile",
    live: false,
  },
];

interface RunResult {
  actionId: string;
  success: boolean;
  blocked?: boolean;
  message: string;
}

export function AgentRunner({ onActivityUpdate, isDemo }: AgentRunnerProps) {
  const [running, setRunning] = useState<string | null>(null);
  const [results, setResults] = useState<RunResult[]>([]);

  const runAgent = async (agentAction: AgentAction) => {
    if (isDemo) {
      // In demo mode, simulate the result
      setRunning(agentAction.id);
      await new Promise((r) => setTimeout(r, 800));

      const result: RunResult = agentAction.action === "simulate-blocked"
        ? { actionId: agentAction.id, success: true, blocked: true, message: "BLOCKED — delete_repo is a critical scope" }
        : { actionId: agentAction.id, success: true, message: `Demo: ${agentAction.label} completed successfully` };

      setResults((prev) => [result, ...prev.slice(0, 4)]);
      setRunning(null);
      return;
    }

    setRunning(agentAction.id);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: agentAction.action }),
      });

      const data = await res.json();

      const result: RunResult = {
        actionId: agentAction.id,
        success: data.success ?? false,
        blocked: data.blocked,
        message: data.activity?.details ?? data.error ?? "Unknown result",
      };

      setResults((prev) => [result, ...prev.slice(0, 4)]);

      // Notify parent to refresh activity log
      onActivityUpdate?.();
    } catch (err) {
      setResults((prev) => [
        {
          actionId: agentAction.id,
          success: false,
          message: err instanceof Error ? err.message : "Network error",
        },
        ...prev.slice(0, 4),
      ]);
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10">
            <Zap className="w-4 h-4 text-indigo-500" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Agent Actions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Run real API calls via Token Vault
            </p>
          </div>
        </div>
      </div>

      <div className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
          {ACTIONS.map((a) => (
            <button
              key={a.id}
              onClick={() => a.live !== false && runAgent(a)}
              disabled={running !== null || a.live === false}
              className={`relative flex flex-col items-start gap-1.5 p-3 rounded-lg border transition-all text-left ${
                a.live === false
                  ? "border-slate-200/60 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02] opacity-50 cursor-not-allowed"
                  : running === a.id
                  ? "border-indigo-300 dark:border-indigo-500/50 bg-indigo-50 dark:bg-indigo-500/10"
                  : "border-slate-200 dark:border-slate-800 hover:border-indigo-200 dark:hover:border-indigo-500/30 bg-slate-50 dark:bg-white/5"
              } disabled:opacity-60`}
            >
              <div className="flex items-center gap-2">
                {running === a.id ? (
                  <Loader2 className="w-4 h-4 text-violet-500 animate-spin" />
                ) : a.icon === "blocked" ? (
                  <ShieldAlert className="w-4 h-4 text-red-500" />
                ) : (
                  <Play className="w-4 h-4 text-violet-500" />
                )}
                <span className="text-xs font-medium text-slate-900 dark:text-white">
                  {a.label}
                </span>
                {a.live === false && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 font-medium">
                    Coming Soon
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {a.description}
              </span>
            </button>
          ))}
        </div>

        {/* Results feed */}
        {results.length > 0 && (
          <div className="space-y-1.5 mt-3">
            <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Results
            </div>
            {results.map((r, i) => (
              <div
                key={`${r.actionId}-${i}`}
                className={`flex items-start gap-2 p-2.5 rounded-lg text-xs ${
                  r.blocked
                    ? "bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20"
                    : r.success
                    ? "bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20"
                    : "bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20"
                }`}
              >
                {r.blocked ? (
                  <ShieldAlert className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
                ) : r.success ? (
                  <CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                )}
                <span className={
                  r.blocked
                    ? "text-red-700 dark:text-red-400"
                    : r.success
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }>
                  {r.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
