"use client";

import { AuditResult, AuditFinding } from "@/lib/audit";
import {
  AlertTriangle,
  AlertCircle,
  Info,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";

interface AuditPanelProps {
  result: AuditResult | null;
  loading?: boolean;
}

function FindingRow({ finding }: { finding: AuditFinding }) {
  const [expanded, setExpanded] = useState(false);

  const severityConfig = {
    critical: {
      Icon: AlertCircle,
      iconClass: "text-red-500",
      badgeClass: "bg-red-50 text-red-700 border-red-100 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20",
      borderClass: "border-l-red-500",
      label: "Critical",
    },
    warning: {
      Icon: AlertTriangle,
      iconClass: "text-amber-500",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
      borderClass: "border-l-amber-500",
      label: "Warning",
    },
    info: {
      Icon: Info,
      iconClass: "text-blue-500",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
      borderClass: "border-l-blue-500",
      label: "Info",
    },
  };

  const cfg = severityConfig[finding.severity];
  const { Icon } = cfg;

  return (
    <div
      className={`border-l-2 ${cfg.borderClass} pl-4 py-3 cursor-pointer select-none`}
      onClick={() => setExpanded((e) => !e)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.iconClass}`} />
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 dark:text-white leading-snug">
              {finding.title}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`text-xs px-1.5 py-0.5 rounded border font-medium ${cfg.badgeClass}`}
              >
                {cfg.label}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {finding.provider}
              </span>
              {finding.scope && (
                <span className="text-xs font-mono text-slate-400 dark:text-slate-500 truncate max-w-[180px]">
                  {finding.scope}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-slate-400">
          {expanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2 text-sm">
          <p className="text-slate-600 dark:text-slate-300">{finding.description}</p>
          <div className="flex items-start gap-1.5 text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 mt-0.5 text-violet-500 shrink-0" />
            <span>{finding.recommendation}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function AuditPanel({ result, loading }: AuditPanelProps) {
  const [filter, setFilter] = useState<"all" | "critical" | "warning" | "info">("all");

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm p-6">
        <div className="h-5 w-32 rounded bg-slate-100 dark:bg-white/10 animate-pulse mb-4" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-slate-100 dark:bg-white/10 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Security Audit</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Connect accounts to run a security analysis
          </p>
        </div>
        <div className="p-12 text-center text-slate-400 dark:text-slate-500">
          <ShieldCheck className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No connections to audit</p>
        </div>
      </div>
    );
  }

  const filtered =
    filter === "all"
      ? result.findings
      : result.findings.filter((f) => f.severity === filter);

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Security Audit</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {result.findings.length === 0
                ? "All permissions look healthy"
                : `${result.findings.length} finding${result.findings.length !== 1 ? "s" : ""} across ${result.totalPermissions} permissions`}
            </p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/10 rounded-lg p-1">
            {(["all", "critical", "warning", "info"] as const).map((f) => {
              const count =
                f === "all"
                  ? result.findings.length
                  : result.findings.filter((x) => x.severity === f).length;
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

      <div className="p-6">
        {filtered.length === 0 ? (
          <div className="text-center py-8 text-slate-400 dark:text-slate-500">
            <ShieldCheck className="w-10 h-10 mx-auto mb-2 text-emerald-400" />
            <p className="text-sm">
              {filter === "all" ? "No issues found — great work!" : `No ${filter} findings`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((finding) => (
              <FindingRow key={finding.id} finding={finding} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
