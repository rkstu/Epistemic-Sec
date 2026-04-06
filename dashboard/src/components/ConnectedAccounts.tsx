"use client";

import { useState, useCallback, useEffect } from "react";
import { ConnectedAccount } from "@/lib/audit";
import {
  Link2,
  Unlink,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Loader2,
} from "lucide-react";

interface ConnectedAccountsProps {
  initialAccounts: ConnectedAccount[];
  onAccountsChange?: (accounts: ConnectedAccount[]) => void;
  isDemo?: boolean;
}

// SVG brand icons as components (lucide-react doesn't include brand icons)
function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/>
    </svg>
  );
}

function SlackIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52z" fill="#E01E5A"/>
      <path d="M6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A"/>
      <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834z" fill="#36C5F0"/>
      <path d="M8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0"/>
      <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834z" fill="#2EB67D"/>
      <path d="M17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D"/>
      <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52z" fill="#ECB22E"/>
      <path d="M15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E"/>
    </svg>
  );
}

const PROVIDER_CONFIG: Record<
  string,
  {
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
    scopes: string[];
    live: boolean;
  }
> = {
  github: {
    label: "GitHub",
    Icon: GithubIcon,
    iconBg: "bg-slate-900 dark:bg-white",
    scopes: ["Read user", "Repo status", "Public repos"],
    live: true,
  },
  google: {
    label: "Google",
    Icon: GoogleIcon,
    iconBg: "bg-white dark:bg-slate-700",
    scopes: ["Gmail read-only", "Calendar read-only", "Drive read-only"],
    live: false,
  },
  slack: {
    label: "Slack",
    Icon: SlackIcon,
    iconBg: "bg-white dark:bg-slate-700",
    scopes: ["Read channels", "Read messages", "Basic identity"],
    live: false,
  },
};

function ProviderIcon({ provider }: { provider: string }) {
  const key = provider.replace("-oauth2", "").toLowerCase();
  const config = PROVIDER_CONFIG[key];
  if (!config) {
    return (
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/10 flex items-center justify-center">
        <Link2 className="w-5 h-5 text-slate-400" />
      </div>
    );
  }
  const { Icon, iconBg } = config;
  return (
    <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center border border-slate-200 dark:border-white/10`}>
      <Icon className="w-5 h-5" />
    </div>
  );
}

function ConnectedAccountRow({
  account,
  onDisconnect,
}: {
  account: ConnectedAccount;
  onDisconnect: (id: string) => void;
}) {
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDisconnect = async () => {
    if (!confirm(`Disconnect ${account.providerLabel}? This will revoke all agent access.`)) return;
    setDisconnecting(true);
    setError(null);
    try {
      const res = await fetch(`/api/connections/${encodeURIComponent(account.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to disconnect");
      onDisconnect(account.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error disconnecting");
    } finally {
      setDisconnecting(false);
    }
  };

  const connectedDate = new Date(account.connectedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 group transition-all hover:border-violet-200 dark:hover:border-violet-500/30">
      <div className="flex items-center gap-3 min-w-0">
        <ProviderIcon provider={account.provider} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-900 dark:text-white">{account.providerLabel}</span>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle className="w-3 h-3" />
              Connected
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {account.email && <span className="mr-2">{account.email}</span>}
            <span>Since {connectedDate}</span>
          </div>
          <div className="flex flex-wrap gap-1 mt-1.5">
            {account.scopes.slice(0, 4).map((scope) => {
              const short = scope.split("/").pop()?.split(":").pop() ?? scope;
              return (
                <span
                  key={scope}
                  title={scope}
                  className="inline-block text-xs px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-100 dark:border-violet-500/20 truncate max-w-[120px]"
                >
                  {short}
                </span>
              );
            })}
            {account.scopes.length > 4 && (
              <span className="text-xs text-slate-400 dark:text-slate-500 self-center">
                +{account.scopes.length - 4} more
              </span>
            )}
          </div>
          {error && (
            <div className="flex items-center gap-1 mt-1 text-xs text-red-500">
              <AlertCircle className="w-3 h-3" />
              {error}
            </div>
          )}
        </div>
      </div>

      <button
        onClick={handleDisconnect}
        disabled={disconnecting}
        className="ml-4 shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10 rounded-lg hover:border-red-300 hover:text-red-600 dark:hover:border-red-500/50 dark:hover:text-red-400 transition-colors disabled:opacity-50"
      >
        {disconnecting ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Unlink className="w-3.5 h-3.5" />
        )}
        {disconnecting ? "Disconnecting..." : "Revoke"}
      </button>
    </div>
  );
}

function ConnectButton({
  providerKey,
  label,
  config,
  onConnect,
}: {
  providerKey: string;
  label: string;
  config: (typeof PROVIDER_CONFIG)[string];
  onConnect: () => void;
}) {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { Icon, iconBg } = config;

  const isLive = config.live;

  const handleConnect = () => {
    if (!isLive) return;
    setConnecting(true);
    setError(null);
    // Browser navigates directly — connectAccount() returns a redirect
    // that must be followed by the browser, not by fetch/AJAX.
    window.location.href = `/api/connections/connect?provider=${providerKey}`;
  };

  return (
    <div className={`flex items-center justify-between p-4 rounded-xl border transition-all ${
      isLive
        ? "bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-violet-200 dark:hover:border-violet-500/30"
        : "bg-slate-50/50 dark:bg-white/[0.02] border-slate-200/60 dark:border-white/5 opacity-60"
    }`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center border border-slate-200 dark:border-white/10`}>
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-900 dark:text-white">{label}</span>
            {!isLive && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 font-medium">
                Coming Soon
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {config.scopes.join(" · ")}
          </div>
          {error && (
            <div className="flex items-center gap-1 mt-1 text-xs text-red-500">
              <AlertCircle className="w-3 h-3" />
              {error}
            </div>
          )}
        </div>
      </div>
      {isLive ? (
        <button
          onClick={handleConnect}
          disabled={connecting}
          className="ml-4 shrink-0 flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-violet-600 to-cyan-500 rounded-xl hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          {connecting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Connecting...
            </>
          ) : (
            <>
              <Link2 className="w-4 h-4" />
              Connect
            </>
          )}
        </button>
      ) : (
        <span className="ml-4 shrink-0 px-4 py-2 text-sm font-medium text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-white/10 rounded-xl cursor-not-allowed">
          Connect
        </span>
      )}
    </div>
  );
}

export function ConnectedAccounts({ initialAccounts, onAccountsChange, isDemo }: ConnectedAccountsProps) {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>(initialAccounts);
  const [refreshing, setRefreshing] = useState(false);
  const [justConnected, setJustConnected] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/connections");
      const data = await res.json();
      const updated: ConnectedAccount[] = data.accounts ?? [];
      // Detect if a new account appeared (user just finished OAuth flow)
      if (updated.length > accounts.length) {
        setJustConnected(true);
        setTimeout(() => setJustConnected(false), 6000);
      }
      setAccounts(updated);
      onAccountsChange?.(updated);
    } finally {
      setRefreshing(false);
    }
  }, [onAccountsChange, accounts.length]);

  // Auto-refresh on mount for auth users — picks up new connections
  // after OAuth redirect (Auth0 session may not be fully hydrated during SSR)
  useEffect(() => {
    if (isDemo) return;
    const timer = setTimeout(() => refresh(), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const handleDisconnect = (id: string) => {
    const updated = accounts.filter((a) => a.id !== id);
    setAccounts(updated);
    onAccountsChange?.(updated);
  };

  const connectedProviders = new Set(
    accounts.map((a) => a.provider.replace("-oauth2", "").toLowerCase())
  );

  const availableProviders = Object.entries(PROVIDER_CONFIG).filter(
    ([key]) => !connectedProviders.has(key)
  );

  return (
    <div className="bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Connected Accounts
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Services your agents can access
          </p>
        </div>
        <button
          onClick={refresh}
          disabled={refreshing}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          title="Refresh connections"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="p-4 space-y-2.5">
        {justConnected && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs font-medium text-emerald-700 dark:text-emerald-400 animate-pulse">
            <CheckCircle className="w-3.5 h-3.5" />
            Account connected via Token Vault! Try running an agent action below.
          </div>
        )}
        {accounts.length > 0 && (
          <>
            <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
              Active Connections
            </div>
            {accounts.map((account) => (
              <ConnectedAccountRow
                key={account.id}
                account={account}
                onDisconnect={handleDisconnect}
              />
            ))}
          </>
        )}

        {availableProviders.length > 0 && (
          <>
            <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-4 mb-2">
              {accounts.length > 0 ? "Add More" : "Connect a Service"}
            </div>
            {availableProviders.map(([key, config]) => (
              <ConnectButton
                key={key}
                providerKey={key}
                label={config.label}
                config={config}
                onConnect={refresh}
              />
            ))}
          </>
        )}

        {accounts.length === 0 && availableProviders.length === 0 && (
          <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-sm">
            All supported providers are connected.
          </div>
        )}
      </div>
    </div>
  );
}
