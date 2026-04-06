"use client";

import { useState } from "react";
import { ActivityEntry } from "@/lib/mockData";
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Filter,
  Globe,
  GitBranch,
  MessageSquare,
  Link2,
} from "lucide-react";

interface ActivityLogProps {
  entries: ActivityEntry[];
  loading?: boolean;
}

function ProviderMiniIcon({ provider }: { provider: string }) {
  const key = provider.replace("-oauth2", "").toLowerCase();
  const iconMap: Record<string, React.ReactNode> = {
    google: <Globe className="w-3.5 h-3.5 text-red-500" />,
    "google-oauth2": <Globe className="w-3.5 h-3.5 text-red-500" />,
    github: <GitBranch className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />,
    slack: <MessageSquare className="w-3.5 h-3.5 text-purple-500" />,
  };
  return (
    <span className="inline-flex items-center justify-center w-5 h-5">
      {iconMap[key] ?? <Link2 className="w-3.5 h-3.5 text-slate-400" />}
    </span>
  );
}

function StatusBadge({ status }: { status: ActivityEntry["status"] }) {
  if (status === "success") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
        <CheckCircle className="w-3.5 h-3.5" />
        Success
      </span>
    );
  }
  if (status === "blocked") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
        <XCircle className="w-3.5 h-3.5" />
        Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
      <AlertTriangle className="w-3.5 h-3.5" />
      Error
    </span>
  );
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function ActivityLog({ entries, loading }: ActivityLogProps) {
  const [filter, setFilter] = useState<"all" | "success" | "blocked" | "error">("all");

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm p-6">
        <div className="h-5 w-40 rounded bg-slate-100 dark:bg-white/10 animate-pulse mb-6" />
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-48 rounded bg-slate-100 dark:bg-white/10 animate-pulse" />
                <div className="h-3 w-32 rounded bg-slate-100 dark:bg-white/10 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const filtered =
    filter === "all" ? entries : entries.filter((e) => e.status === filter);

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Agent Activity</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Every API call made by AI agents on your behalf
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/10 rounded-lg p-1">
              {(["all", "success", "blocked", "error"] as const).map((f) => {
                const count =
                  f === "all" ? entries.length : entries.filter((e) => e.status === f).length;
                return (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors capitalize ${
                      filter === f
                        ? "bg-white dark:bg-white/20 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    }`}
                  >
                    {f === "all" ? `All (${count})` : `${f} (${count})`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        {filtered.length === 0 ? (
          <div className="text-center py-10 text-slate-400 dark:text-slate-500">
            <Clock className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No activity to display</p>
          </div>
        ) : (
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute left-4 top-0 bottom-0 w-px bg-slate-100 dark:bg-white/10" />

            <div className="space-y-5 pl-10">
              {filtered.map((entry, idx) => (
                <div key={entry.id} className="relative">
                  {/* Dot — first entry gets a pulse ring */}
                  <div
                    className={`absolute -left-[26px] top-1 w-3 h-3 rounded-full border-2 border-white dark:border-slate-800 ${
                      entry.status === "success"
                        ? "bg-emerald-400"
                        : entry.status === "blocked"
                        ? "bg-red-400"
                        : "bg-amber-400"
                    }`}
                  >
                    {idx === 0 && (
                      <span className={`absolute inset-0 rounded-full animate-ping opacity-50 ${
                        entry.status === "success"
                          ? "bg-emerald-400"
                          : entry.status === "blocked"
                          ? "bg-red-400"
                          : "bg-amber-400"
                      }`} />
                    )}
                  </div>

                  <div className="group">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <ProviderMiniIcon provider={entry.provider} />
                          <span className="text-sm font-medium text-slate-900 dark:text-white">
                            {entry.action}
                          </span>
                          <StatusBadge status={entry.status} />
                        </div>

                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {entry.agentName}
                          </span>
                          <span className="text-xs text-slate-300 dark:text-slate-600">·</span>
                          <div className="flex flex-wrap gap-1">
                            {entry.scopes.slice(0, 2).map((scope) => {
                              const short = scope.split("/").pop()?.split(":").pop() ?? scope;
                              return (
                                <span
                                  key={scope}
                                  title={scope}
                                  className="text-xs font-mono text-slate-400 dark:text-slate-500"
                                >
                                  {short}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        {entry.details && (
                          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                            {entry.details}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                          {formatRelativeTime(entry.timestamp)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
