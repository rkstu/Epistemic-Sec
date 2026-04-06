"use client";

import {
  BookOpen,
  CheckCircle,
  AlertTriangle,
  Copy,
  ExternalLink,
  Shield,
  Key,
  GitBranch,
  Lock,
  Server,
  Terminal,
} from "lucide-react";
import { useState } from "react";

function CopyBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group mt-2 mb-3">
      <pre className={`text-xs font-mono bg-slate-900 dark:bg-slate-950 text-slate-300 p-4 rounded-xl overflow-x-auto leading-relaxed ${language === "bash" ? "text-emerald-300" : ""}`}>
        {code}
      </pre>
      <button
        onClick={handleCopy}
        className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white opacity-0 group-hover:opacity-100 transition-all"
        title="Copy"
      >
        {copied ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

function Section({ icon: Icon, title, children, color = "violet" }: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
  color?: "violet" | "cyan" | "emerald" | "amber" | "red";
}) {
  const colors = {
    violet: "from-violet-500 to-violet-600",
    cyan: "from-cyan-500 to-cyan-600",
    emerald: "from-emerald-500 to-emerald-600",
    amber: "from-amber-500 to-amber-600",
    red: "from-red-500 to-red-600",
  };

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${colors[color]} flex items-center justify-center`}>
            <Icon className="w-4 h-4 text-white" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
        </div>
      </div>
      <div className="p-6 text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-3">
        {children}
      </div>
    </div>
  );
}

function Prereq({ done, label }: { done: boolean; label: string }) {
  return (
    <div className={`flex items-center gap-2 p-2.5 rounded-lg border ${
      done
        ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20"
        : "bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10"
    }`}>
      {done ? (
        <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
      ) : (
        <div className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-600 shrink-0" />
      )}
      <span className={`text-xs ${done ? "text-emerald-700 dark:text-emerald-300" : "text-slate-600 dark:text-slate-400"}`}>
        {label}
      </span>
    </div>
  );
}

export function DevDocs() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border border-violet-200 dark:border-violet-500/20 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-400 flex items-center justify-center shadow-lg">
            <BookOpen className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Developer Documentation
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Complete setup guide for deploying Epistemic Sec with Auth0 Token Vault.
              Follow these steps to get a fully working instance with real GitHub API integration.
            </p>
          </div>
        </div>
      </div>

      {/* Prerequisites Checklist */}
      <Section icon={CheckCircle} title="Prerequisites Checklist" color="emerald">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Prereq done={true} label="Node.js 18+ installed" />
          <Prereq done={true} label="Auth0 account (free tier works)" />
          <Prereq done={true} label="GitHub account" />
          <Prereq done={true} label="Vercel account (for deployment)" />
          <Prereq done={true} label="@auth0/nextjs-auth0 v4 SDK" />
          <Prereq done={true} label="Next.js 16 with proxy.ts" />
        </div>
      </Section>

      {/* Step 1: Auth0 Application */}
      <Section icon={Key} title="1. Auth0 Application Setup" color="violet">
        <p>Create a <strong>Regular Web Application</strong> in Auth0 Dashboard.</p>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Application URLs</div>
          <div className="grid grid-cols-1 gap-2">
            {[
              ["Allowed Callback URLs", "http://localhost:3000/auth/callback, https://<vercel-url>/auth/callback"],
              ["Allowed Logout URLs", "http://localhost:3000, https://<vercel-url>"],
              ["Allowed Web Origins", "http://localhost:3000, https://<vercel-url>"],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 p-2.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
                <code className="text-[11px] font-mono text-violet-600 dark:text-violet-400">{value}</code>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Required Grant Types</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Settings → Advanced Settings → Grant Types:
          </p>
          <div className="flex flex-wrap gap-2">
            {["Authorization Code", "Refresh Token", "Token Vault"].map((grant) => (
              <span key={grant} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-100 dark:border-violet-500/20 font-medium">
                <CheckCircle className="w-3 h-3" />
                {grant}
              </span>
            ))}
          </div>
        </div>
      </Section>

      {/* Step 2: GitHub App */}
      <Section icon={GitBranch} title="2. GitHub App (NOT OAuth App)" color="cyan">
        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 mb-3">
          <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
          <div className="text-xs text-red-700 dark:text-red-300">
            <strong>You must use a GitHub App, not a GitHub OAuth App.</strong> OAuth Apps do not return refresh tokens.
            Token Vault requires provider refresh tokens to manage and renew access automatically.
            Using an OAuth App will cause: <code className="bg-red-100 dark:bg-red-500/20 px-1 rounded">&quot;Federated connection Refresh Token not found&quot;</code>
          </div>
        </div>

        <p>Create at: <strong>github.com → Settings → Developer settings → GitHub Apps → New</strong></p>

        <div className="space-y-2 mt-3">
          {[
            ["GitHub App name", "Your app name (globally unique)"],
            ["Homepage URL", "https://<your-vercel-url>"],
            ["Callback URL", "https://<your-auth0-domain>/login/callback"],
            ["Webhook Active", "Unchecked (not needed)"],
            ["Where can this be installed?", "Any account (so judges/users can authorize)"],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 p-2.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
              <code className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">{value}</code>
            </div>
          ))}
        </div>

        <p className="mt-3">After creating, note the <strong>Client ID</strong> and generate a <strong>Client Secret</strong>.</p>
      </Section>

      {/* Step 3: Auth0 Connection */}
      <Section icon={Lock} title="3. Auth0 GitHub Connection" color="emerald">
        <p><strong>Auth0 Dashboard → Authentication → Social → GitHub</strong></p>

        <ol className="list-decimal list-inside space-y-2 mt-2 text-xs">
          <li>Enter the <strong>GitHub App</strong> Client ID and Client Secret</li>
          <li>Under <strong>Permissions/Scopes</strong>, check: <code>read:user</code>, <code>user:email</code>, and any additional scopes</li>
          <li>Under <strong>Offline Access</strong> — check it (requests refresh tokens from GitHub)</li>
          <li>
            In the <strong>Purpose</strong> section, toggle ON: <strong>&quot;Use for Connected Accounts for Token Vault&quot;</strong>
            <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 font-bold">MOST MISSED STEP</span>
          </li>
          <li>Enable the connection for your application under <strong>Applications → Your App → Connections</strong></li>
        </ol>
      </Section>

      {/* Step 4: SDK Config */}
      <Section icon={Terminal} title="4. SDK Configuration" color="violet">
        <p>The Auth0Client must target the <strong>My Account API</strong> audience with the <code>create:me:connected_accounts</code> scope:</p>

        <CopyBlock code={`// src/lib/auth0.ts
import { Auth0Client } from "@auth0/nextjs-auth0/server";

export const auth0 = new Auth0Client({
  authorizationParameters: {
    scope: "openid profile email offline_access create:me:connected_accounts",
    audience: \`https://\${process.env.AUTH0_DOMAIN}/me/\`,
  },
});`} language="typescript" />

        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-4 mb-2">Why each parameter matters</div>
        <div className="space-y-1.5">
          {[
            ["offline_access", "Grants a refresh token — required for token exchange"],
            ["create:me:connected_accounts", "Permission to create connect tickets via My Account API"],
            ["audience: /me/", "Forces Auth0 to issue JWTs (not opaque tokens) for My Account API"],
          ].map(([param, desc]) => (
            <div key={param} className="flex items-start gap-2 text-xs">
              <code className="shrink-0 text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10 px-1.5 py-0.5 rounded font-mono">{param}</code>
              <span className="text-slate-500 dark:text-slate-400">{desc}</span>
            </div>
          ))}
        </div>
      </Section>

      {/* Step 5: Environment Variables */}
      <Section icon={Server} title="5. Environment Variables" color="amber">
        <CopyBlock code={`AUTH0_DOMAIN=<your-tenant>.us.auth0.com
AUTH0_CLIENT_ID=<your-client-id>
AUTH0_CLIENT_SECRET=<your-client-secret>
AUTH0_SECRET=$(openssl rand -hex 32)
APP_BASE_URL=http://localhost:3000`} language="bash" />

        <p className="mt-2">For Vercel, use <code>printf</code> (not <code>echo</code>) to avoid trailing newlines:</p>
        <CopyBlock code={`printf 'your-value' | vercel env add AUTH0_DOMAIN production`} language="bash" />
      </Section>

      {/* Troubleshooting */}
      <Section icon={AlertTriangle} title="Troubleshooting" color="red">
        <div className="space-y-2">
          {[
            { error: "401 \"Invalid Token\" from /me/v1/*", cause: "Opaque token sent — wrong audience", fix: "Set audience to https://{domain}/me/" },
            { error: "403 \"Insufficient Scope\"", cause: "Missing create:me:connected_accounts", fix: "Add to authorizationParameters.scope" },
            { error: "Federated connection Refresh Token not found", cause: "GitHub OAuth App (no refresh tokens)", fix: "Use a GitHub App instead (Section 2)" },
            { error: "connectAccount() redirect fails via fetch", cause: "AJAX can't follow cross-origin redirects", fix: "Use window.location.href navigation" },
            { error: "Opaque tokens despite correct audience", cause: "Stale session from before config change", fix: "Logout at /auth/logout, login again" },
          ].map((row) => (
            <div key={row.error} className="p-3 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
              <code className="text-[11px] font-mono text-red-600 dark:text-red-400">{row.error}</code>
              <div className="flex items-start gap-4 mt-1.5">
                <div className="text-xs">
                  <span className="text-slate-400">Cause: </span>
                  <span className="text-slate-600 dark:text-slate-300">{row.cause}</span>
                </div>
                <div className="text-xs">
                  <span className="text-slate-400">Fix: </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{row.fix}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2 p-3 rounded-lg bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20">
          <ExternalLink className="w-4 h-4 text-violet-500 mt-0.5 shrink-0" />
          <div className="text-xs text-violet-700 dark:text-violet-300">
            <strong>Auth0 Logs are your best friend.</strong> Go to Auth0 Dashboard → Monitoring → Logs.
            Red entries show the exact rejection reason for any failed request.
          </div>
        </div>
      </Section>

      {/* MFA */}
      <Section icon={Shield} title="6. Important: MFA Policy" color="red">
        <p>
          Go to <strong>Auth0 Dashboard → Security → Multi-factor Auth</strong> and set MFA policy to <strong>Never</strong>.
        </p>
        <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 mt-2">
          <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
          <span className="text-xs text-amber-700 dark:text-amber-300">
            Token Vault cannot retrieve access tokens when MFA is set to &quot;Always&quot;. This is a known Auth0 limitation.
          </span>
        </div>
      </Section>
    </div>
  );
}
