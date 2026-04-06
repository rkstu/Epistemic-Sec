"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { ConnectedAccount, AuditResult, runSecurityAudit } from "@/lib/audit";
import { ActivityEntry } from "@/lib/mockData";
import { SecurityScore } from "./SecurityScore";
import { ConnectedAccounts } from "./ConnectedAccounts";

import { ActivityLog } from "./ActivityLog";
import { PermissionMatrix } from "./PermissionMatrix";
import { HowItWorks } from "./HowItWorks";

import { AgentRunner } from "./AgentRunner";
import { PolicyEditor } from "./PolicyEditor";
import { ComparisonView } from "./ComparisonView";
import { DastFindings } from "./DastFindings";
import { DevDocs } from "./DevDocs";

const RadarChart7D = dynamic(() => import("./RadarChart7D").then(m => ({ default: m.RadarChart7D })), { ssr: false });
import {
  Shield,
  Activity,
  Key,
  LayoutGrid,
  List,
  RefreshCw,
  Info,
  ShieldCheck,
  Crosshair,
  BookOpen,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Zap,
  Play,
  Upload,
  FileUp,
  CheckCircle2,
  Trash2,
} from "lucide-react";

interface DashboardProps {
  initialAccounts: ConnectedAccount[];
  initialActivity?: ActivityEntry[];
  userEmail: string;
  userName?: string;
  userPicture?: string;
  isDemo?: boolean;
}

type Tab = "overview" | "dast" | "activity" | "matrix" | "policies" | "how" | "docs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ScanResults = any;

const NAV_ITEMS: { id: Tab; label: string; sub?: string; icon: React.ComponentType<{ className?: string }>; section: string }[] = [
  { id: "overview", label: "Overview", sub: "Security posture", icon: LayoutGrid, section: "Dashboard" },
  { id: "dast", label: "Attack Simulation", sub: "Before vs. after", icon: Crosshair, section: "Dashboard" },
  { id: "activity", label: "Activity Log", sub: "API call history", icon: Activity, section: "Dashboard" },
  { id: "policies", label: "Security Rules", sub: "Block or allow scopes", icon: ShieldCheck, section: "Security" },
  { id: "matrix", label: "Permissions", sub: "Scopes & risk levels", icon: List, section: "Security" },
  { id: "how", label: "How It Works", sub: "Architecture guide", icon: Info, section: "Resources" },
  { id: "docs", label: "Setup Guide", sub: "Integration steps", icon: BookOpen, section: "Resources" },
];

export function Dashboard({ initialAccounts, initialActivity, userEmail, userName, userPicture, isDemo }: DashboardProps) {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>(initialAccounts);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(
    isDemo ? runSecurityAudit(initialAccounts) : null
  );
  const [activity, setActivity] = useState<ActivityEntry[]>(initialActivity ?? []);
  const [auditLoading, setAuditLoading] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [scanData, setScanData] = useState<ScanResults | null>(null);
  const [scanSource, setScanSource] = useState<"demo" | "upload" | "none">("none");
  const [scanUploading, setScanUploading] = useState(false);
  const [scanUploadMsg, setScanUploadMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const refreshAudit = useCallback(async () => {
    if (isDemo) { setAuditResult(runSecurityAudit(initialAccounts)); return; }
    setAuditLoading(true);
    try {
      const res = await fetch("/api/audit");
      if (res.ok) { const data = await res.json(); setAuditResult(data); }
    } finally { setAuditLoading(false); }
  }, [isDemo, initialAccounts]);

  const refreshActivity = useCallback(async () => {
    if (isDemo) return;
    setActivityLoading(true);
    try {
      const agentRes = await fetch("/api/agent");
      const agentData = agentRes.ok ? await agentRes.json() : { activity: [] };
      setActivity(agentData.activity ?? []);
    } finally { setActivityLoading(false); }
  }, [isDemo]);

  const loadScanResults = useCallback(async () => {
    if (isDemo) {
      // Demo mode: load static benchmark data
      try {
        const res = await fetch("/scan_results.json");
        if (res.ok) {
          const data = await res.json();
          setScanData(data);
          setScanSource("demo");
        }
      } catch { /* ignore */ }
    } else {
      // Auth mode: check if user has uploaded scan results
      try {
        const res = await fetch("/api/scan-results");
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            setScanData(json.data);
            setScanSource("upload");
          }
        }
      } catch { /* ignore */ }
    }
  }, [isDemo]);

  useEffect(() => {
    refreshAudit();
    refreshActivity();
    loadScanResults();
  }, [refreshAudit, refreshActivity, loadScanResults]);

  const handleAccountsChange = (updated: ConnectedAccount[]) => {
    setAccounts(updated);
    setTimeout(refreshAudit, 300);
  };

  const handleScanUpload = async (file: File) => {
    setScanUploading(true);
    setScanUploadMsg(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch("/api/scan-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      });
      const result = await res.json();
      if (res.ok) {
        setScanData(json);
        setScanSource("upload");
        setScanUploadMsg("Scan results uploaded successfully!");
        setTimeout(() => setScanUploadMsg(null), 4000);
      } else {
        setScanUploadMsg(result.error || "Upload failed");
      }
    } catch {
      setScanUploadMsg("Invalid JSON file. Run: epistemic-sec compare --mock -o scan_results.json");
    } finally {
      setScanUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleClearScan = async () => {
    try {
      await fetch("/api/scan-results", { method: "DELETE" });
      setScanData(null);
      setScanSource("none");
    } catch { /* ignore */ }
  };

  const totalPermissions = accounts.reduce((sum, a) => sum + a.scopes.length, 0);
  const blockedCount = activity.filter(e => e.status === "blocked").length;
  const successCount = activity.filter(e => e.status === "success").length;

  const currentNav = NAV_ITEMS.find(n => n.id === tab);
  const sections = [...new Set(NAV_ITEMS.map(n => n.section))];

  const hasAccounts = accounts.length > 0;
  const hasActivity = activity.length > 0;
  const hasScanData = scanData !== null;

  return (
    <div className="min-h-screen bg-[var(--background)] flex">
      {/* Demo banner */}
      {isDemo && (
        <div className="fixed top-0 left-0 right-0 z-[60] bg-indigo-600 text-white text-center py-1.5 text-xs font-semibold tracking-wide">
          <Zap className="w-3 h-3 inline mr-1.5 -mt-0.5" />
          DEMO MODE — Viewing sample data.{" "}
          <a href="/auth/login" className="underline underline-offset-2 hover:text-indigo-200">Sign in</a>{" "}
          to connect your own accounts.
        </div>
      )}

      {/* Sidebar Overlay (mobile) */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`fixed lg:sticky ${isDemo ? 'top-8' : 'top-0'} left-0 z-50 h-screen w-60 bg-white dark:bg-[#0d1117] border-r border-slate-200 dark:border-slate-800 flex flex-col ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Shield className="w-3.5 h-3.5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">Epistemic Sec</div>
            <div className="text-[9px] text-slate-400 dark:text-slate-500 font-medium tracking-wide uppercase">DAST for AI Agents</div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden ml-auto p-1 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5">
          {sections.map(section => (
            <div key={section} className="mb-3">
              <div className="text-[9px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-2.5 mb-1">
                {section}
              </div>
              {NAV_ITEMS.filter(n => n.section === section).map(item => {
                const Icon = item.icon;
                const active = tab === item.id;
                const badge = item.id === "dast" && hasScanData
                  ? scanData.before.analysis.findings.filter((f: { severity: string }) => f.severity === "critical").length
                  : item.id === "activity" && blockedCount > 0
                    ? blockedCount
                    : null;
                const badgeColor = item.id === "dast"
                  ? "bg-red-100 dark:bg-red-500/15 text-red-600 dark:text-red-400"
                  : "bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400";
                return (
                  <button
                    key={item.id}
                    onClick={() => { setTab(item.id); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg mb-0.5 ${
                      active
                        ? "bg-indigo-50 dark:bg-indigo-500/10"
                        : "hover:bg-slate-50 dark:hover:bg-white/5"
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-indigo-500" : "text-slate-400 dark:text-slate-500"}`} />
                    <div className="flex-1 min-w-0 text-left">
                      <div className={`text-[13px] font-medium leading-tight ${
                        active ? "text-indigo-700 dark:text-indigo-300" : "text-slate-700 dark:text-slate-300"
                      }`}>{item.label}</div>
                      {item.sub && (
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 leading-tight mt-0.5">{item.sub}</div>
                      )}
                    </div>
                    {badge !== null && (
                      <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 ${badgeColor}`}>
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 p-3 shrink-0">
          <div className="flex items-center gap-2.5">
            {userPicture ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={userPicture} alt="" className="w-7 h-7 rounded-full ring-2 ring-slate-200 dark:ring-slate-700" />
            ) : (
              <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {(userName ?? userEmail)?.[0]?.toUpperCase() ?? "U"}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {userName ?? userEmail}
              </div>
            </div>
            <a
              href={isDemo ? "/" : "/auth/logout"}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
              title={isDemo ? "Exit Demo" : "Sign Out"}
            >
              <LogOut className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className={`flex-1 min-w-0 ${isDemo ? 'pt-8' : ''}`}>
        <header className={`sticky ${isDemo ? 'top-8' : 'top-0'} z-30 h-12 bg-white/80 dark:bg-[#0b0f1a]/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 flex items-center px-4 lg:px-5`}>
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 -ml-2 mr-2 text-slate-400 hover:text-slate-600">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400 dark:text-slate-500">{currentNav?.section}</span>
            <ChevronRight className="w-3 h-3 text-slate-300 dark:text-slate-600" />
            <span className="font-medium text-slate-900 dark:text-white">{currentNav?.label}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {hasScanData && (
              <button
                onClick={() => setTab("dast")}
                className={`hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-semibold cursor-pointer ${
                  scanData.comparison.after_passed
                    ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20"
                    : "bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/20"
                }`}
              >
                <span className={`status-dot ${scanData.comparison.after_passed ? 'status-dot-success' : 'status-dot-error'}`} />
                Scan: {scanData.comparison.after_passed ? "PASS" : "FAIL"} {Math.round(scanData.comparison.after_total * 100)}%
              </button>
            )}
          </div>
        </header>

        <main className="p-4 lg:p-5 max-w-[1400px]">

          {/* ── OVERVIEW TAB ─────────────────────────────── */}
          {tab === "overview" && (
            <div key="overview" className="space-y-4 tab-content">

              {/* Tab intro */}
              <div className="mb-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Security Overview</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Your AI agent&apos;s security posture at a glance — connected accounts, permissions, and recent activity.
                </p>
              </div>

              {/* Key insight — for returning users who have data */}
              {!isDemo && hasAccounts && (
                <KeyInsight
                  accounts={accounts}
                  totalPermissions={totalPermissions}
                  blockedCount={blockedCount}
                  successCount={successCount}
                  auditResult={auditResult}
                />
              )}

              {/* Post-connection guide — shown to auth users who connected but haven't run actions yet */}
              {!isDemo && hasAccounts && !hasActivity && (
                <div className="bg-gradient-to-br from-emerald-50 to-cyan-50 dark:from-emerald-500/5 dark:to-cyan-500/5 border border-emerald-200 dark:border-emerald-500/20 rounded-xl p-5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                    {accounts[0]?.providerLabel ?? "Service"} connected via Token Vault
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-3">
                    Your agent now has scoped, short-lived access to {accounts[0]?.providerLabel ?? "the service"}. Here&apos;s what you can do:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button onClick={() => document.getElementById("agent-runner")?.scrollIntoView({ behavior: "smooth" })} className="flex items-start gap-2 p-2.5 rounded-lg bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 transition-colors text-left">
                      <Play className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white">Run Agent Actions</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">List repos, read profile — all via Token Vault token exchange</div>
                      </div>
                    </button>
                    <button onClick={() => document.getElementById("agent-runner")?.scrollIntoView({ behavior: "smooth" })} className="flex items-start gap-2 p-2.5 rounded-lg bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 transition-colors text-left">
                      <Shield className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white">Test a Blocked Action</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">See the Policy Engine deny a dangerous scope like delete_repo</div>
                      </div>
                    </button>
                    <button onClick={() => setTab("matrix")} className="flex items-start gap-2 p-2.5 rounded-lg bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 transition-colors text-left">
                      <Key className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white">Review Permissions</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">See which OAuth scopes your agent has and their risk levels</div>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Product explainer — demo mode or first-time auth user */}
              {(isDemo || !hasAccounts) && (
                <div className="bg-gradient-to-br from-indigo-50 to-violet-50 dark:from-indigo-500/5 dark:to-violet-500/5 border border-indigo-200 dark:border-indigo-500/20 rounded-xl p-5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                    {isDemo ? "What is Epistemic Sec?" : "Welcome to Epistemic Sec"}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-3">
                    AI agents that call external APIs (GitHub, Google, Slack) need OAuth tokens. If those tokens are too broad or long-lived, a single prompt injection can leak data, delete repos, or send emails as you.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-white/60 dark:bg-white/5">
                      <Crosshair className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white">We Attack</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Inject SQL, extract credentials, simulate abuse — real payloads, not theory</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-white/60 dark:bg-white/5">
                      <Shield className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white">Token Vault Protects</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Auth0 scopes tokens down, limits lifetime, blocks unauthorized actions</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-white/60 dark:bg-white/5">
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white">We Prove It</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">7-dimension score shows exactly what improved and what&apos;s still at risk</div>
                      </div>
                    </div>
                  </div>
                  {isDemo && hasScanData && (
                    <button
                      onClick={() => setTab("dast")}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
                    >
                      See the attack results <ChevronRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Getting Started Checklist */}
              <GettingStartedChecklist
                hasAccounts={hasAccounts}
                hasActivity={hasActivity}
                hasAudit={auditResult !== null && hasAccounts}
                isDemo={!!isDemo}
                onNavigate={setTab}
              />

              {/* Stat cards — always show REAL user data, never scan_results.json */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger-children">
                {(hasAccounts || isDemo) ? (
                  <SecurityScore result={auditResult} loading={auditLoading} />
                ) : (
                  <MetricCard label="Security Score" value="--" sub="Connect an account to start" icon={<Shield className="w-4 h-4" />} iconColor="indigo" tooltip="Your agent's overall security posture based on OAuth scope audit. Higher is better. 85+ is good." />
                )}
                <MetricCard
                  label="Connected"
                  value={accounts.length}
                  sub={hasAccounts ? accounts.map(a => a.providerLabel).join(", ") : "No accounts yet"}
                  icon={<Key className="w-4 h-4" />}
                  iconColor={hasAccounts ? "indigo" : "amber"}
                  tooltip="Number of external services (GitHub, Google, etc.) your AI agent can access via Auth0 Token Vault."
                />
                <MetricCard
                  label="Permissions"
                  value={totalPermissions}
                  sub={totalPermissions > 0 ? "OAuth scopes granted" : "No scopes yet"}
                  icon={<List className="w-4 h-4" />}
                  iconColor="cyan"
                  tooltip="Total OAuth scopes granted across all connected accounts. Fewer scopes = smaller blast radius if compromised."
                />
                <MetricCard
                  label="Activity"
                  value={activity.length}
                  sub={hasActivity ? `${successCount} ok · ${blockedCount} blocked` : "No actions yet"}
                  icon={<Activity className="w-4 h-4" />}
                  iconColor={blockedCount > 0 ? "red" : hasActivity ? "emerald" : "amber"}
                  tooltip="Total API calls made by your agent. Blocked calls mean the policy engine prevented a dangerous action."
                />
              </div>

              {/* DAST summary card — compact link to full DAST tab */}
              {hasScanData && (
                <button
                  onClick={() => setTab("dast")}
                  className="w-full text-left bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 card-hover"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center">
                        <Crosshair className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">Attack Simulation Results</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {scanData.before.analysis.findings.length} findings · Before{" "}
                          <span className="text-red-500 font-medium">{Math.round(scanData.comparison.before_total * 100)}%</span>
                          {" → After "}
                          <span className="text-emerald-500 font-medium">{Math.round(scanData.comparison.after_total * 100)}%</span>
                          {" · "}
                          <span className="text-emerald-500 font-medium">+{Math.round(scanData.comparison.improvement * 100)}% improvement</span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                </button>
              )}

              {/* Connected Accounts + Agent Runner */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ConnectedAccounts initialAccounts={accounts} onAccountsChange={handleAccountsChange} isDemo={isDemo} />
                <div id="agent-runner">
                  <AgentRunner onActivityUpdate={refreshActivity} isDemo={isDemo} />
                </div>
              </div>
            </div>
          )}

          {/* ── DAST TAB ─────────────────────────────────── */}
          {tab === "dast" && (
            <div key="dast" className="tab-content">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Attack Simulation Results</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  We attacked the same AI agent twice — once without protection, once with Auth0 Token Vault. Real payloads, real responses.
                </p>
              </div>
              {hasScanData && (
                <div className="bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-slate-800 rounded-xl p-4 mb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-500" />
                      <span className="text-slate-600 dark:text-slate-400"><span className="font-semibold text-red-600 dark:text-red-400">Without Token Vault:</span> Agent holds long-lived API keys. SQL injection extracts real credentials. No scope limits.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span className="text-slate-600 dark:text-slate-400"><span className="font-semibold text-emerald-600 dark:text-emerald-400">With Token Vault:</span> Same attacks, but tokens are scoped, short-lived, and dangerous actions are blocked by Auth0.</span>
                    </div>
                  </div>
                </div>
              )}
              {/* Upload success/error message */}
              {scanUploadMsg && (
                <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium mb-3 ${
                  scanUploadMsg.includes("success")
                    ? "bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                    : "bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400"
                }`}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {scanUploadMsg}
                </div>
              )}

              {hasScanData ? (
                <div className="space-y-4">
                  {/* Source indicator + actions */}
                  {!isDemo && scanSource === "upload" && (
                    <div className="flex items-center justify-between bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 rounded-lg px-3 py-2">
                      <span className="text-xs text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                        <FileUp className="w-3.5 h-3.5" />
                        Showing your uploaded scan results
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer font-medium flex items-center gap-1">
                          <Upload className="w-3 h-3" />
                          Re-upload
                          <input
                            type="file"
                            accept=".json"
                            className="hidden"
                            onChange={(e) => e.target.files?.[0] && handleScanUpload(e.target.files[0])}
                          />
                        </label>
                        <button onClick={handleClearScan} className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1">
                          <Trash2 className="w-3 h-3" />
                          Clear
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    <RadarChart7D dimensions={scanData.comparison.dimensions} beforeTotal={scanData.comparison.before_total} afterTotal={scanData.comparison.after_total} />
                    <ComparisonView before={scanData.before} after={scanData.after} improvement={scanData.comparison.improvement} />
                  </div>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    <DastFindings findings={scanData.before.analysis.findings} attackPaths={scanData.before.analysis.attack_paths} hasTokenVault={scanData.before.analysis.has_token_vault} hasCiba={scanData.before.analysis.has_ciba} agentName={scanData.before.name} />
                    <DastFindings findings={scanData.after.analysis.findings} attackPaths={scanData.after.analysis.attack_paths} hasTokenVault={scanData.after.analysis.has_token_vault} hasCiba={scanData.after.analysis.has_ciba} agentName={scanData.after.name} />
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleScanUpload(e.target.files[0])}
                  />
                  <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center mx-auto mb-4">
                    <Crosshair className="w-6 h-6 text-indigo-500 dark:text-indigo-400" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">No scan results yet</h3>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 max-w-lg mx-auto leading-relaxed">
                    Run the DAST scanner locally, then upload the results to see them here.
                  </p>

                  {/* Step-by-step instructions */}
                  <div className="mt-5 max-w-md mx-auto text-left space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">1</span>
                      <div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">Run the scanner</div>
                        <pre className="mt-1 text-[11px] font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-600 dark:text-slate-300">pip install epistemic-sec{"\n"}epistemic-sec compare --mock -o scan_results.json</pre>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">2</span>
                      <div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">Upload the results</div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Click below to upload your <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded text-[10px]">scan_results.json</code> file.</p>
                      </div>
                    </div>
                  </div>

                  {/* Upload button */}
                  {!isDemo && (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={scanUploading}
                      className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 active:scale-[0.98] transition-all disabled:opacity-50"
                    >
                      {scanUploading ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {scanUploading ? "Uploading..." : "Upload scan_results.json"}
                    </button>
                  )}

                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-4">
                    {isDemo ? "Demo results are loaded automatically." : "Or "}
                    {!isDemo && (
                      <a href="/?demo=true" className="text-indigo-500 hover:text-indigo-600 font-medium underline underline-offset-2">
                        view the demo
                      </a>
                    )}
                    {!isDemo && " to see example results with real attack payloads."}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── ACTIVITY TAB ─────────────────────────────── */}
          {tab === "activity" && (
            <div key="activity" className="space-y-4 tab-content">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">Activity Log</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every API call your agent makes — successful, blocked, or pending approval.
                  </p>
                </div>
                <button onClick={refreshActivity} disabled={activityLoading} className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-white/5">
                  <RefreshCw className={`w-3.5 h-3.5 ${activityLoading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
              {hasActivity || activityLoading ? (
                <ActivityLog entries={activity} loading={activityLoading} />
              ) : (
                <EmptyState
                  icon={Activity}
                  title="No activity yet"
                  description="Run agent actions from the Overview tab to see API calls, blocked requests, and scope usage here."
                  actionLabel="Go to Overview"
                  onAction={() => setTab("overview")}
                />
              )}
            </div>
          )}

          {tab === "matrix" && (
            <div key="matrix" className="tab-content space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Permissions</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Which OAuth scopes each connected service has — and the risk level of each permission.
                </p>
              </div>
              <PermissionMatrix accounts={accounts} />
            </div>
          )}
          {tab === "policies" && (
            <div key="policies" className="tab-content space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Security Rules</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Define rules that block, downgrade, or allow specific OAuth scopes when your agent requests them.
                </p>
              </div>
              <PolicyEditor isDemo={isDemo} userScopes={accounts.flatMap(a => a.scopes)} />
            </div>
          )}
          {tab === "how" && (
            <div key="how" className="tab-content space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">How It Works</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  How Auth0 Token Vault isolates your agent&apos;s credentials — scoped, short-lived, never stored in agent memory.
                </p>
              </div>
              <HowItWorks />
            </div>
          )}
          {tab === "docs" && (
            <div key="docs" className="tab-content space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Setup Guide</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Step-by-step instructions to integrate Epistemic Sec with your own AI agents and Auth0 tenant.
                </p>
              </div>
              <DevDocs />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/* ── Key Insight ─────────────────────────────────────────── */
function KeyInsight({
  accounts,
  totalPermissions,
  blockedCount,
  successCount,
  auditResult,
}: {
  accounts: ConnectedAccount[];
  totalPermissions: number;
  blockedCount: number;
  successCount: number;
  auditResult: AuditResult | null;
}) {
  // Pick the most important insight to surface
  let icon: React.ReactNode;
  let color: string;
  let message: string;

  if (blockedCount > 0) {
    icon = <ShieldCheck className="w-4 h-4" />;
    color = "bg-amber-50 dark:bg-amber-500/5 border-amber-200 dark:border-amber-500/20 text-amber-800 dark:text-amber-300";
    message = `${blockedCount} agent action${blockedCount > 1 ? "s were" : " was"} blocked by the policy engine. Your security rules are working.`;
  } else if (auditResult && auditResult.score < 70) {
    icon = <Shield className="w-4 h-4" />;
    color = "bg-red-50 dark:bg-red-500/5 border-red-200 dark:border-red-500/20 text-red-800 dark:text-red-300";
    message = `Security score is ${auditResult.score}/100. Review your permissions — ${totalPermissions} OAuth scopes across ${accounts.length} account${accounts.length > 1 ? "s" : ""}.`;
  } else if (totalPermissions > 10) {
    icon = <Key className="w-4 h-4" />;
    color = "bg-cyan-50 dark:bg-cyan-500/5 border-cyan-200 dark:border-cyan-500/20 text-cyan-800 dark:text-cyan-300";
    message = `${totalPermissions} OAuth scopes granted across ${accounts.length} service${accounts.length > 1 ? "s" : ""}. Consider using the Security Rules tab to limit high-risk scopes.`;
  } else {
    icon = <ShieldCheck className="w-4 h-4" />;
    color = "bg-emerald-50 dark:bg-emerald-500/5 border-emerald-200 dark:border-emerald-500/20 text-emerald-800 dark:text-emerald-300";
    message = `${accounts.length} service${accounts.length > 1 ? "s" : ""} connected with ${totalPermissions} scopes.${successCount > 0 ? ` ${successCount} successful agent action${successCount > 1 ? "s" : ""} logged.` : " Run agent actions to start building your activity log."}`;
  }

  return (
    <div className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs font-medium ${color}`}>
      {icon}
      <span>{message}</span>
    </div>
  );
}

/* ── Getting Started Checklist ────────────────────────────── */
function GettingStartedChecklist({
  hasAccounts,
  hasActivity,
  hasAudit,
  isDemo,
  onNavigate,
}: {
  hasAccounts: boolean;
  hasActivity: boolean;
  hasAudit: boolean;
  isDemo: boolean;
  onNavigate?: (tab: Tab) => void;
}) {
  const steps = [
    { label: "Connect a service", done: hasAccounts || isDemo, hint: "Link GitHub via Auth0 Token Vault so your agent can access APIs securely.", action: undefined as (() => void) | undefined },
    { label: "Run agent actions", done: hasActivity || isDemo, hint: "Test your agent's API calls — list repos, read profile, or simulate a blocked request. Scroll down to Agent Actions.", action: hasAccounts && !hasActivity ? () => { document.getElementById("agent-runner")?.scrollIntoView({ behavior: "smooth" }); } : undefined },
    { label: "Review security audit", done: hasAudit || isDemo, hint: "Check your security score and view permission risk analysis.", action: hasAccounts ? () => onNavigate?.("matrix") : undefined },
  ];

  const completedCount = steps.filter(s => s.done).length;
  const allDone = completedCount === steps.length;

  // Hide checklist once all steps are complete
  if (allDone) return null;

  const progressPct = (completedCount / steps.length) * 100;

  return (
    <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Getting Started</h3>
            <p className="text-[10px] text-slate-400 dark:text-slate-500">{completedCount} of {steps.length} steps complete</p>
          </div>
        </div>
      </div>
      {/* Progress bar */}
      <div className="h-1 bg-slate-100 dark:bg-slate-800 rounded-full mb-3 overflow-hidden">
        <div className="h-full bg-indigo-500 rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
      </div>
      {/* Steps */}
      <div className="space-y-1.5">
        {steps.map((step, i) => (
          <button
            key={i}
            onClick={step.action}
            className={`w-full flex items-start gap-2.5 p-2.5 rounded-lg text-left transition-colors ${
              step.action ? "hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer" : "cursor-default"
            }`}
          >
            <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
              step.done
                ? "bg-emerald-100 dark:bg-emerald-500/20"
                : "border-2 border-slate-200 dark:border-slate-700"
            }`}>
              {step.done && (
                <svg className="w-3 h-3 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
            <div className="min-w-0">
              <div className={`text-xs font-medium ${step.done ? "text-slate-400 dark:text-slate-500 line-through" : "text-slate-900 dark:text-white"}`}>
                {step.label}
              </div>
              {!step.done && (
                <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 leading-relaxed">{step.hint}</div>
              )}
            </div>
            {step.action && !step.done && (
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5 ml-auto" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── Tooltip ──────────────────────────────────────────────── */
function Tooltip({ text, children }: { text: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      {children}
      {show && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1.5 text-[10px] leading-relaxed text-white bg-slate-900 dark:bg-slate-700 rounded-lg shadow-lg whitespace-normal w-48 text-center z-50 pointer-events-none animate-fade-in">
          {text}
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900 dark:border-t-slate-700" />
        </span>
      )}
    </span>
  );
}

/* ── Metric Card ───────────────────────────────────────────── */
function MetricCard({
  label,
  value,
  sub,
  change,
  changeType,
  icon,
  iconColor,
  tooltip,
}: {
  label: string;
  value: string | number;
  sub: string;
  change?: string;
  changeType?: "positive" | "negative";
  icon: React.ReactNode;
  iconColor: "emerald" | "red" | "indigo" | "cyan" | "amber";
  tooltip?: string;
}) {
  const colors = {
    emerald: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    red: "bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400",
    indigo: "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    cyan: "bg-cyan-50 dark:bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
    amber: "bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400",
  };

  return (
    <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 card-hover">
      <div className="flex items-center justify-between mb-2">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${colors[iconColor]}`}>
          {icon}
        </div>
        <div className="flex items-center gap-1.5">
          {change && (
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
              changeType === "positive"
                ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400"
            }`}>
              {change}
            </span>
          )}
          {tooltip && (
            <Tooltip text={tooltip}>
              <Info className="w-3 h-3 text-slate-300 dark:text-slate-600 cursor-help" />
            </Tooltip>
          )}
        </div>
      </div>
      <div className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{value}</div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">{label}</div>
      <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{sub}</div>
    </div>
  );
}

/* ── Empty State ───────────────────────────────────────────── */
function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
        <Icon className="w-5 h-5 text-slate-400 dark:text-slate-500" />
      </div>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{title}</h3>
      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
        >
          <Play className="w-3 h-3" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}
