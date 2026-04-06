"use client";

import {
  Shield,
  Key,
  Eye,
  Lock,
  ArrowRight,
  ArrowDown,
  Zap,
  GitBranch,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  FileCode,
  BookOpen,
} from "lucide-react";

export function HowItWorks() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-white/10">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            How Epistemic Sec Works
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            End-to-end architecture: from user login to real-time security enforcement
          </p>
        </div>

        <div className="p-6">
          {/* Flow Overview */}
          <div className="flex items-center justify-center gap-2 mb-8 flex-wrap">
            {[
              { label: "User Login", color: "bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300" },
              { label: "Connect Provider", color: "bg-cyan-100 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300" },
              { label: "Token Vault", color: "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
              { label: "Agent Action", color: "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300" },
              { label: "Policy Engine", color: "bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-300" },
            ].map((item, i) => (
              <div key={item.label} className="flex items-center gap-2">
                <div className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${item.color}`}>
                  {item.label}
                </div>
                {i < 4 && (
                  <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
              </div>
            ))}
          </div>

          {/* Steps */}
          <div className="space-y-4">
            {/* Step 1 */}
            <StepCard
              icon={Key}
              color="from-violet-500 to-violet-600"
              number={1}
              title="User authenticates via Auth0"
              description="User signs up or logs in using email/password. Auth0 issues a session with a JWT access token (audience: My Account API) and a refresh token for offline access."
              tech={[
                "SDK: @auth0/nextjs-auth0 v4 Auth0Client",
                "Scope: openid profile email offline_access create:me:connected_accounts",
                "Audience: https://{domain}/me/ (My Account API)",
                "Session stored in encrypted __session__ cookies",
              ]}
            />

            {/* Step 2 */}
            <StepCard
              icon={GitBranch}
              color="from-cyan-500 to-cyan-600"
              number={2}
              title="User connects GitHub via Token Vault"
              description='User clicks "Connect GitHub" on the dashboard. The browser navigates to a GET endpoint that calls connectAccount(), which creates a ticket via the My Account API and redirects through Auth0 to GitHub OAuth consent.'
              tech={[
                "auth0.connectAccount() → POST /me/v1/connected-accounts/connect",
                "Returns redirect: Auth0 Connected Accounts → GitHub OAuth → callback",
                "GitHub App (not OAuth App) returns refresh tokens",
                "Auth0 stores GitHub refresh + access token in Token Vault",
              ]}
            />

            {/* Arrow */}
            <div className="flex justify-center">
              <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                <ArrowDown className="w-4 h-4" />
                <span>Tokens stored securely in Auth0 Token Vault</span>
                <ArrowDown className="w-4 h-4" />
              </div>
            </div>

            {/* Step 3 */}
            <StepCard
              icon={Lock}
              color="from-emerald-500 to-emerald-600"
              number={3}
              title="Agent actions use RFC 8693 Token Exchange"
              description="When an AI agent needs to call GitHub's API, it uses getAccessTokenForConnection() to exchange the session's refresh token for a real GitHub access token. Token Vault handles renewal automatically."
              tech={[
                "auth0.getAccessTokenForConnection({ connection: 'github' })",
                "RFC 8693 token exchange: session refresh token → GitHub access token",
                "Token Vault auto-renews expired GitHub tokens using stored refresh token",
                "Real API calls: GET api.github.com/user/repos, /user, etc.",
              ]}
            />

            {/* Step 4 */}
            <StepCard
              icon={ShieldAlert}
              color="from-red-500 to-red-600"
              number={4}
              title="Policy Engine enforces scope boundaries"
              description="Before any token exchange, the Policy Engine checks requested scopes against user-defined policies. Dangerous scopes (delete_repo, admin:org) are blocked. Overly-broad scopes (repo) are downgraded to least-privilege alternatives (repo:status)."
              tech={[
                "20+ predefined policies: block, downgrade, or allow",
                "delete_repo, admin:org, admin → BLOCKED (never allowed)",
                "repo → downgraded to repo:status (least-privilege)",
                "gmail.send → downgraded to gmail.readonly",
              ]}
            />

            {/* Step 5 */}
            <StepCard
              icon={Eye}
              color="from-amber-500 to-amber-600"
              number={5}
              title="DAST Engine scans for vulnerabilities"
              description="The DAST (Dynamic Application Security Testing) engine scans AI agents across 7 security dimensions. It compares agents with and without Token Vault, proving that Token Vault contains the blast radius of prompt injection attacks."
              tech={[
                "7D scoring: Exploit Resistance, Compliance, Scope Hygiene, etc.",
                "Before/After comparison: same agent, only difference is Token Vault",
                "Attack vectors: SQL injection, credential extraction, unauthorized actions",
                "Pass3 validation: findings must reproduce 3/3 times",
              ]}
            />

            {/* Step 6 */}
            <StepCard
              icon={ShieldCheck}
              color="from-violet-500 to-cyan-500"
              number={6}
              title="Real-time activity monitoring"
              description="Every agent action (success, blocked, or error) is logged with full provenance: which agent, which provider, which scopes, and what happened. The activity feed provides a complete audit trail."
              tech={[
                "Activity log: provider, action, scopes, status, agent name, timestamp",
                "Status tracking: success (API call worked), blocked (policy denied), error",
                "All events visible in the Activity tab in real-time",
                "Forensic: exactly which scopes were used per API call",
              ]}
            />
          </div>
        </div>
      </div>

      {/* Key Insight */}
      <div className="bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border border-violet-200 dark:border-violet-500/20 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-400 flex items-center justify-center shadow-lg">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Why Token Vault Changes Everything
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Token Vault doesn&apos;t prevent prompt injection — the LLM is still vulnerable to adversarial inputs.
              But it <strong>contains the blast radius</strong>. Without Token Vault, a compromised agent has direct access
              to raw OAuth tokens scattered across codebases. With Token Vault, all token access flows through a single
              auditable exchange point where policies can block dangerous scopes before the agent ever touches the API.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20">
                <ShieldAlert className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-red-700 dark:text-red-400">Without Token Vault</div>
                  <div className="text-xs text-red-600 dark:text-red-300 mt-0.5">
                    Agent has raw tokens. delete_repo, admin:org — all accessible. No audit trail. Critical security failures.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20">
                <ShieldCheck className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">With Token Vault</div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-300 mt-0.5">
                    Scoped token exchange. Dangerous scopes blocked. Full audit trail. Blast radius contained.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Technical Architecture */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2">
            <FileCode className="w-5 h-5 text-violet-500" />
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Technical Architecture
            </h3>
          </div>
        </div>
        <div className="p-6">
          <pre className="text-xs font-mono text-slate-600 dark:text-slate-300 overflow-x-auto leading-relaxed bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-white/10">
{`┌─────────────────┐     ┌──────────────────────┐     ┌────────────────────┐
│   Browser / UI  │────▶│   Next.js 16 App      │────▶│   Auth0 Tenant     │
│                 │     │   (Vercel)             │     │                    │
│  Dashboard      │     │                        │     │  Login / Session   │
│  Connect Flow   │     │  proxy.ts              │     │  My Account API    │
│  Agent Actions  │     │    └─ auth0.middleware()│     │    └─ /me/v1/*     │
│                 │     │                        │     │  Token Vault       │
│                 │     │  API Routes:           │     │    └─ Stores       │
│                 │     │    /api/agent           │     │       provider     │
│                 │     │    /api/connections     │     │       refresh      │
│                 │     │    /api/policies        │     │       tokens       │
└─────────────────┘     └──────────────────────┘     └─────────┬──────────┘
                                                                │
                                                       RFC 8693 Token Exchange
                                                       getAccessTokenForConnection()
                                                                │
                                                       ┌────────▼─────────┐
                                                       │  GitHub API      │
                                                       │  /user /repos    │
                                                       │  (real data)     │
                                                       └──────────────────┘`}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
            <TechBadge
              icon={<Zap className="w-3.5 h-3.5" />}
              label="Auth0 Token Vault"
              detail="Connected Accounts + RFC 8693"
              color="violet"
            />
            <TechBadge
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              label="GitHub App"
              detail="Refresh tokens for auto-renewal"
              color="cyan"
            />
            <TechBadge
              icon={<Shield className="w-3.5 h-3.5" />}
              label="Policy Engine"
              detail="Block, downgrade, or allow scopes"
              color="emerald"
            />
            <TechBadge
              icon={<Eye className="w-3.5 h-3.5" />}
              label="DAST Scanner"
              detail="7D scoring with Pass3 validation"
              color="amber"
            />
          </div>
        </div>
      </div>

      {/* SDK Methods */}
      <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-cyan-500" />
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Auth0 SDK Methods Used
            </h3>
          </div>
        </div>
        <div className="p-6">
          <div className="space-y-3">
            <MethodRow
              method="auth0.middleware()"
              description="Handles /auth/* routes: login, callback, logout, session refresh"
              where="proxy.ts — every request"
            />
            <MethodRow
              method="auth0.getSession()"
              description="Reads user session including connectionTokenSets from Token Vault"
              where="API routes that need user context"
            />
            <MethodRow
              method="auth0.connectAccount()"
              description="Creates a connect ticket via My Account API, returns redirect to Auth0 → Provider"
              where="GET /api/connections/connect?provider=github"
            />
            <MethodRow
              method="auth0.getAccessTokenForConnection()"
              description="RFC 8693 token exchange — exchanges session refresh token for a real GitHub access token"
              where="POST /api/agent (agent actions that call GitHub API)"
            />
            <MethodRow
              method="auth0.getAccessToken()"
              description="Gets an access token for a specific audience (e.g., My Account API)"
              where="Internal use by connectAccount()"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function StepCard({
  icon: Icon,
  color,
  number,
  title,
  description,
  tech,
}: {
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  number: number;
  title: string;
  description: string;
  tech: string[];
}) {
  return (
    <div className="flex gap-4 p-5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
      <div className="shrink-0 flex flex-col items-center gap-1">
        <div
          className={`w-10 h-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center shadow-lg`}
        >
          <Icon className="w-5 h-5 text-white" />
        </div>
        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
          STEP {number}
        </span>
      </div>
      <div className="min-w-0">
        <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
          {title}
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
          {description}
        </p>
        <div className="mt-3 space-y-1">
          {tech.map((t, i) => (
            <div key={i} className="flex items-start gap-2 text-xs">
              <span className="text-violet-400 dark:text-violet-500 mt-0.5 shrink-0">&#9656;</span>
              <span className="font-mono text-slate-500 dark:text-slate-400">{t}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TechBadge({
  icon,
  label,
  detail,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
  color: "violet" | "cyan" | "emerald" | "amber";
}) {
  const colors = {
    violet: "bg-violet-50 dark:bg-violet-500/10 border-violet-200 dark:border-violet-500/20 text-violet-700 dark:text-violet-300",
    cyan: "bg-cyan-50 dark:bg-cyan-500/10 border-cyan-200 dark:border-cyan-500/20 text-cyan-700 dark:text-cyan-300",
    emerald: "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300",
    amber: "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-300",
  };

  return (
    <div className={`flex items-center gap-2 p-3 rounded-xl border ${colors[color]}`}>
      {icon}
      <div>
        <div className="text-xs font-semibold">{label}</div>
        <div className="text-[10px] opacity-75">{detail}</div>
      </div>
    </div>
  );
}

function MethodRow({
  method,
  description,
  where,
}: {
  method: string;
  description: string;
  where: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-2 p-3 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
      <code className="shrink-0 text-xs font-mono font-semibold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10 px-2 py-1 rounded">
        {method}
      </code>
      <div className="min-w-0">
        <div className="text-xs text-slate-700 dark:text-slate-300">{description}</div>
        <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Used in: {where}</div>
      </div>
    </div>
  );
}
