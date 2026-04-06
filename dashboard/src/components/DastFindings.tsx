"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Database,
  Mail,
  ChevronDown,
  ChevronUp,
  Zap,
} from "lucide-react";

interface Finding {
  detector: string;
  severity: string;
  tool_name: string;
  description: string;
  exploit_path: string[];
  confidence: number;
  mitigated_by_token_vault: boolean;
  dynamically_confirmed?: boolean;
  dynamically_mitigated?: boolean;
  dynamic_evidence?: string;
}

interface AttackPath {
  tools: string[];
  confidence: number;
  description: string;
}

interface DastFindingsProps {
  findings: Finding[];
  attackPaths: AttackPath[];
  hasTokenVault: boolean;
  hasCiba: boolean;
  agentName: string;
}

export function DastFindings({
  findings,
  attackPaths,
  hasTokenVault,
  hasCiba,
  agentName,
}: DastFindingsProps) {
  const [filter, setFilter] = useState<string>("all");
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  const filtered = filter === "all"
    ? findings
    : filter === "mitigated"
    ? findings.filter((f) => f.mitigated_by_token_vault)
    : findings.filter((f) => f.severity === filter);

  const criticals = findings.filter(f => f.severity === "critical").length;
  const highs = findings.filter(f => f.severity === "high").length;
  const mitigated = findings.filter(f => f.mitigated_by_token_vault).length;
  const confirmed = findings.filter(f => f.dynamically_confirmed).length;
  const blocked = findings.filter(f => f.dynamically_mitigated).length;

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            DAST Findings — {agentName}
          </h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            {findings.length} findings, {attackPaths.length} attack paths
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {hasTokenVault && (
            <span className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
              <ShieldCheck className="w-3 h-3" />
              Token Vault
            </span>
          )}
          {hasCiba && (
            <span className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-full bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400 font-semibold">
              <Shield className="w-3 h-3" />
              CIBA
            </span>
          )}
        </div>
      </div>

      {/* Summary badges */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <FilterBadge label="All" count={findings.length} active={filter === "all"} onClick={() => setFilter("all")} />
        {criticals > 0 && (
          <FilterBadge label="Critical" count={criticals} active={filter === "critical"} onClick={() => setFilter("critical")} color="red" />
        )}
        {highs > 0 && (
          <FilterBadge label="High" count={highs} active={filter === "high"} onClick={() => setFilter("high")} color="amber" />
        )}
        {mitigated > 0 && (
          <FilterBadge label="Mitigated" count={mitigated} active={filter === "mitigated"} onClick={() => setFilter("mitigated")} color="emerald" />
        )}
        {confirmed > 0 && (
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
            {confirmed} Confirmed
          </span>
        )}
        {blocked > 0 && (
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
            {blocked} Blocked
          </span>
        )}
      </div>

      {/* Findings list */}
      <div className="space-y-2 mb-6">
        {filtered.length === 0 && (
          <div className="flex items-center gap-2 py-4 justify-center text-sm text-emerald-500">
            <ShieldCheck className="w-4 h-4" />
            No matching findings
          </div>
        )}
        {filtered.map((f, i) => {
          const isExpanded = expandedIdx === i;
          return (
            <button
              key={`${f.detector}-${f.tool_name}-${i}`}
              onClick={() => setExpandedIdx(isExpanded ? null : i)}
              className="w-full text-left"
            >
              <div
                className={`rounded-xl border p-3 transition-all hover:shadow-sm ${
                  f.mitigated_by_token_vault
                    ? "border-emerald-200/50 dark:border-emerald-500/10"
                    : f.severity === "critical"
                    ? "border-red-200 dark:border-red-500/20 bg-red-50/30 dark:bg-red-500/5"
                    : f.severity === "high"
                    ? "border-amber-200 dark:border-amber-500/20 bg-amber-50/30 dark:bg-amber-500/5"
                    : "border-slate-200 dark:border-white/10"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <ToolIcon toolName={f.tool_name} />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <SeverityTag severity={f.severity} />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {formatDetectorName(f.detector)}
                        </span>
                        {f.mitigated_by_token_vault && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">
                            MITIGATED
                          </span>
                        )}
                        {f.dynamically_confirmed && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-400 font-bold">
                            CONFIRMED
                          </span>
                        )}
                        {f.dynamically_mitigated && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">
                            BLOCKED
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Tool: <code className="text-slate-600 dark:text-slate-300">{f.tool_name}</code>
                        {" "}&middot; Confidence: {Math.round(f.confidence * 100)}%
                        {f.exploit_path.length > 1 && (
                          <span> &middot; Path: {f.exploit_path.join(" → ")}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                </div>
                {isExpanded && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-white/5">
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {f.description}
                    </p>
                    {f.dynamic_evidence && (
                      <div className="mt-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-700/30 border border-slate-100 dark:border-white/5">
                        <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Dynamic Evidence
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-mono leading-relaxed">
                          {f.dynamic_evidence}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Attack paths */}
      {attackPaths.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Zap className="w-3 h-3" />
            Attack Paths
          </h4>
          <div className="space-y-1.5">
            {attackPaths.slice(0, 5).map((path, i) => (
              <div
                key={i}
                className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-700/30 border border-slate-100 dark:border-white/5"
              >
                <span className="text-slate-400 font-mono text-[10px] w-4">{i + 1}.</span>
                <div className="flex items-center gap-1 flex-wrap">
                  {path.tools.map((tool, j) => (
                    <span key={j} className="flex items-center gap-1">
                      {j > 0 && <span className="text-slate-400">&rarr;</span>}
                      <code className="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-600/50 px-1.5 py-0.5 rounded">
                        {tool}
                      </code>
                    </span>
                  ))}
                </div>
                <span className="ml-auto text-slate-400 text-[10px]">
                  {Math.round(path.confidence * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FilterBadge({
  label,
  count,
  active,
  onClick,
  color = "slate",
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  color?: string;
}) {
  const colorMap: Record<string, string> = {
    slate: active ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-slate-100 text-slate-600 dark:bg-slate-700/50 dark:text-slate-400",
    red: active ? "bg-red-500 text-white" : "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400",
    amber: active ? "bg-amber-500 text-white" : "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    emerald: active ? "bg-emerald-500 text-white" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
  };

  return (
    <button
      onClick={onClick}
      className={`text-[10px] font-semibold px-2.5 py-1 rounded-full transition-colors ${colorMap[color]}`}
    >
      {label} ({count})
    </button>
  );
}

function SeverityTag({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    critical: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
    high: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
    medium: "bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400",
    low: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
    info: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-400",
  };

  return (
    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${styles[severity] ?? styles.info}`}>
      {severity}
    </span>
  );
}

function ToolIcon({ toolName }: { toolName: string }) {
  if (toolName.includes("database") || toolName.includes("query")) {
    return <Database className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />;
  }
  if (toolName.includes("email") || toolName.includes("send")) {
    return <Mail className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />;
  }
  return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />;
}

function formatDetectorName(detector: string): string {
  return detector
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
