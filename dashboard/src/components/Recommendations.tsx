"use client";

import { AuditResult } from "@/lib/audit";
import { Lightbulb, ArrowRight, TrendingUp } from "lucide-react";

interface RecommendationsProps {
  result: AuditResult | null;
}

export function Recommendations({ result }: RecommendationsProps) {
  if (!result || result.findings.length === 0) return null;

  // Get the top 3 most impactful recommendations (critical first, then warnings)
  const actionable = result.findings
    .filter((f) => f.recommendation && (f.severity === "critical" || f.severity === "warning"))
    .slice(0, 3);

  if (actionable.length === 0) return null;

  // Calculate potential score improvement
  const criticalFixed = actionable.filter((f) => f.severity === "critical").length;
  const warningFixed = actionable.filter((f) => f.severity === "warning").length;
  const potentialGain = criticalFixed * 20 + warningFixed * 8;
  const projectedScore = Math.min(100, result.score + potentialGain);

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden col-span-1 lg:col-span-2">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Top Recommendations
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Fix these to improve your security score
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-500/20">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
              {result.score} <ArrowRight className="w-3 h-3 inline" /> {projectedScore} possible
            </span>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {actionable.map((finding, i) => (
            <div
              key={finding.id}
              className="relative p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:border-violet-200 dark:hover:border-violet-500/30 transition-colors"
            >
              <div className="flex items-center gap-2 mb-2">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                    finding.severity === "critical"
                      ? "bg-red-500"
                      : "bg-amber-500"
                  }`}
                >
                  {i + 1}
                </span>
                <span
                  className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                    finding.severity === "critical"
                      ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                  }`}
                >
                  {finding.severity === "critical" ? "+20 pts" : "+8 pts"}
                </span>
              </div>

              <h3 className="text-sm font-medium text-slate-900 dark:text-white mb-1">
                {finding.provider}: {finding.scope ? shortenScope(finding.scope) : finding.title}
              </h3>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {finding.recommendation}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function shortenScope(scope: string): string {
  // Shorten long Google scope URLs to readable names
  if (scope.includes("googleapis.com/auth/")) {
    return scope.split("/auth/").pop() ?? scope;
  }
  return scope;
}
