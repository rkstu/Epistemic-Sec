"use client";

import { useState } from "react";
import { AuditResult } from "@/lib/audit";

interface SecurityScoreProps {
  result: AuditResult | null;
  loading?: boolean;
}

function ScoreInfo() {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      <svg className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 cursor-help" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" />
      </svg>
      {show && (
        <span className="absolute bottom-full right-0 mb-1.5 px-3 py-2 text-[10px] leading-relaxed text-white bg-slate-900 dark:bg-slate-700 rounded-lg shadow-lg w-56 z-50 pointer-events-none">
          <span className="font-semibold block mb-1">How this score is calculated</span>
          Starts at 100. Each critical scope (delete_repo, admin:org, full drive access) deducts 20 points. Each high-risk scope (write access, send email) deducts 8 points. Read-only scopes are safe.
          <span className="absolute top-full right-4 border-4 border-transparent border-t-slate-900 dark:border-t-slate-700" />
        </span>
      )}
    </span>
  );
}

export function SecurityScore({ result, loading }: SecurityScoreProps) {
  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-4">Security Score</div>
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-full bg-slate-100 dark:bg-white/10 animate-pulse" />
          <div className="space-y-2">
            <div className="h-4 w-20 rounded bg-slate-100 dark:bg-white/10 animate-pulse" />
            <div className="h-3 w-28 rounded bg-slate-100 dark:bg-white/10 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Security Score</span>
          <ScoreInfo />
        </div>
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-full border-4 border-slate-200 dark:border-slate-800 flex items-center justify-center">
            <span className="text-xl font-bold text-slate-400">--</span>
          </div>
          <div>
            <div className="text-sm text-slate-500 dark:text-slate-400">Connect an account</div>
            <div className="text-xs text-slate-400 dark:text-slate-500">to calculate your score</div>
          </div>
        </div>
      </div>
    );
  }

  const { score, grade, criticalCount, warningCount } = result;

  const circumference = 2 * Math.PI * 36;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const scoreColor =
    score >= 85
      ? { stroke: "#10b981", text: "text-emerald-400", label: "Excellent" }
      : score >= 70
      ? { stroke: "#3b82f6", text: "text-blue-400", label: "Good" }
      : score >= 55
      ? { stroke: "#f59e0b", text: "text-amber-400", label: "Fair" }
      : score >= 40
      ? { stroke: "#f97316", text: "text-orange-400", label: "Poor" }
      : { stroke: "#ef4444", text: "text-red-400", label: "Critical" };

  return (
    <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-5 card-hover">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Security Score</span>
        <ScoreInfo />
      </div>
      <div className="flex items-center gap-5">
        <div className="relative w-20 h-20 shrink-0">
          <svg width="80" height="80" viewBox="0 0 80 80" className="-rotate-90">
            <circle
              cx="40"
              cy="40"
              r="36"
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="40"
              cy="40"
              r="36"
              fill="none"
              stroke={scoreColor.stroke}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: "stroke-dashoffset 0.8s ease" }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`text-xl font-bold ${scoreColor.text}`}>{score}</span>
          </div>
        </div>

        <div>
          <div className={`text-lg font-semibold ${scoreColor.text}`}>
            Grade {grade} — {scoreColor.label}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 space-y-0.5">
            {criticalCount > 0 && (
              <div className="text-red-500">
                {criticalCount} critical scope{criticalCount !== 1 ? "s" : ""} (−{criticalCount * 20} pts)
              </div>
            )}
            {warningCount > 0 && (
              <div className="text-amber-500">
                {warningCount} high-risk scope{warningCount !== 1 ? "s" : ""} (−{warningCount * 8} pts)
              </div>
            )}
            {criticalCount === 0 && warningCount === 0 && (
              <div className="text-emerald-500">All scopes are low-risk</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
