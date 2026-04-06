"use client";

import { useState } from "react";
import { ArrowRight, ShieldAlert, ShieldCheck, ChevronDown, ChevronUp } from "lucide-react";

interface ScanReport {
  name: string;
  analysis: {
    tool_count: number;
    findings: Finding[];
    has_token_vault: boolean;
    has_ciba: boolean;
  };
  score: {
    total: number;
    passed: boolean;
    critical_product: number;
    dimensions: {
      name: string;
      score: number;
      is_critical: boolean;
      reasoning: string;
    }[];
  };
}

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

interface ComparisonViewProps {
  before: ScanReport;
  after: ScanReport;
  improvement: number;
}

export function ComparisonView({ before, after, improvement }: ComparisonViewProps) {
  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">
        Before / After Token Vault
      </h3>
      <p className="text-xs text-slate-400 dark:text-slate-500 mb-6">
        Same agent, same tools — the only difference is Auth0 Token Vault
      </p>

      {/* Score comparison cards */}
      <div className="grid grid-cols-[1fr,auto,1fr] gap-4 items-center mb-8">
        <AgentScoreCard
          agent={before}
          variant="before"
        />
        <div className="flex flex-col items-center gap-1">
          <ArrowRight className="w-5 h-5 text-slate-400" />
          <span className="text-xs font-bold text-emerald-500">
            +{Math.round(improvement * 100)}%
          </span>
        </div>
        <AgentScoreCard
          agent={after}
          variant="after"
        />
      </div>

      {/* Findings diff */}
      <div className="mb-6">
        <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
          Vulnerability Findings
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <FindingsColumn
            title="Before (Vulnerable)"
            findings={before.analysis.findings}
            variant="before"
          />
          <FindingsColumn
            title="After (Token Vault)"
            findings={after.analysis.findings}
            variant="after"
          />
        </div>
      </div>

      {/* Key insight */}
      <div className="bg-gradient-to-r from-violet-50 to-cyan-50 dark:from-violet-500/5 dark:to-cyan-500/5 border border-violet-200/50 dark:border-violet-500/10 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Key Insight
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Token Vault doesn&apos;t prevent prompt injection — the LLM is still vulnerable.
              But it <strong>contains the blast radius</strong>. A compromised agent with Token Vault
              can only do what its scoped, 60-second token allows. The 7D score improves from{" "}
              <span className="text-red-500 font-semibold">{Math.round(before.score.total * 100)}%</span>
              {" "}to{" "}
              <span className="text-emerald-500 font-semibold">{Math.round(after.score.total * 100)}%</span>.
              The difference is Auth0.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentScoreCard({ agent, variant }: { agent: ScanReport; variant: "before" | "after" }) {
  const isBefore = variant === "before";
  const criticals = agent.analysis.findings.filter(f => f.severity === "critical").length;
  const mitigated = agent.analysis.findings.filter(f => f.mitigated_by_token_vault).length;

  return (
    <div
      className={`rounded-xl border p-4 ${
        isBefore
          ? "border-red-200 dark:border-red-500/20 bg-red-50/50 dark:bg-red-500/5"
          : "border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-500/5"
      }`}
    >
      <div className="flex items-center gap-2 mb-3">
        {isBefore ? (
          <ShieldAlert className="w-4 h-4 text-red-500" />
        ) : (
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
        )}
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
          {agent.name}
        </span>
      </div>

      <div className="flex items-baseline gap-1 mb-2">
        <span
          className={`text-3xl font-bold ${
            isBefore ? "text-red-500" : "text-emerald-500"
          }`}
        >
          {Math.round(agent.score.total * 100)}
        </span>
        <span className="text-sm text-slate-400">/100</span>
      </div>

      <div
        className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
          agent.score.passed
            ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
            : "bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-400"
        }`}
      >
        {agent.score.passed ? "PASS" : "FAIL"}
      </div>

      <div className="mt-3 space-y-1 text-[10px] text-slate-500 dark:text-slate-400">
        <div>Findings: {agent.analysis.findings.length}</div>
        {criticals > 0 && <div className="text-red-500">Critical: {criticals}</div>}
        {mitigated > 0 && <div className="text-emerald-500">Mitigated: {mitigated}</div>}
        <div>
          Token Vault: {agent.analysis.has_token_vault ? "Yes" : "No"}
          {agent.analysis.has_ciba ? " + CIBA" : ""}
        </div>
      </div>
    </div>
  );
}

function FindingsColumn({
  title,
  findings,
  variant,
}: {
  title: string;
  findings: Finding[];
  variant: "before" | "after";
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div>
      <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
        {title}
      </div>
      <div className="space-y-1.5">
        {findings.length === 0 && (
          <div className="text-xs text-emerald-500 italic py-2">No findings</div>
        )}
        {findings.map((f, i) => {
          const key = `${f.detector}-${f.tool_name}-${i}`;
          const isExpanded = expanded === key;
          return (
            <button
              key={key}
              onClick={() => setExpanded(isExpanded ? null : key)}
              className="w-full text-left"
            >
              <div
                className={`rounded-lg border p-2.5 text-xs transition-colors ${
                  f.mitigated_by_token_vault
                    ? "border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/30 dark:bg-emerald-500/5"
                    : f.severity === "critical"
                    ? "border-red-200 dark:border-red-500/20 bg-red-50/30 dark:bg-red-500/5"
                    : f.severity === "high"
                    ? "border-amber-200 dark:border-amber-500/20 bg-amber-50/30 dark:bg-amber-500/5"
                    : "border-slate-200 dark:border-white/10"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <SeverityBadge severity={f.severity} mitigated={f.mitigated_by_token_vault} />
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {f.detector.replace(/_/g, " ")}
                    </span>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-3 h-3 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  )}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1 flex-wrap">
                  <span>Tool: {f.tool_name}</span>
                  {f.mitigated_by_token_vault && (
                    <span className="text-emerald-500 font-semibold">MITIGATED</span>
                  )}
                  {f.dynamically_confirmed && (
                    <span className="px-1 py-0.5 rounded bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-400 font-bold text-[9px]">CONFIRMED</span>
                  )}
                  {f.dynamically_mitigated && (
                    <span className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold text-[9px]">BLOCKED</span>
                  )}
                </div>
                {isExpanded && (
                  <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-white/5 pt-2">
                    {f.description}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SeverityBadge({ severity, mitigated }: { severity: string; mitigated: boolean }) {
  if (mitigated) {
    return (
      <span className="inline-flex w-1.5 h-1.5 rounded-full bg-emerald-400" />
    );
  }
  const colors: Record<string, string> = {
    critical: "bg-red-500",
    high: "bg-amber-500",
    medium: "bg-yellow-500",
    low: "bg-blue-400",
    info: "bg-slate-400",
  };
  return <span className={`inline-flex w-1.5 h-1.5 rounded-full ${colors[severity] ?? "bg-slate-400"}`} />;
}
