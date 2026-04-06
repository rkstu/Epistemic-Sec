import { cookies } from "next/headers";
import { auth0 } from "@/lib/auth0";
import { Dashboard } from "@/components/Dashboard";
import { ConnectedAccount } from "@/lib/audit";
import { DEMO_ACCOUNTS, DEMO_ACTIVITY } from "@/lib/demoData";
import { isRevoked } from "./api/connections/[id]/route";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const isDemo = params.demo === "true";

  // Demo mode: show full dashboard without auth
  if (isDemo) {
    return (
      <Dashboard
        initialAccounts={DEMO_ACCOUNTS}
        initialActivity={DEMO_ACTIVITY}
        userEmail="alex@example.com"
        userName="Alex Chen"
        isDemo
      />
    );
  }

  const session = await auth0.getSession();

  // If user is authenticated, clear any stale demo cookie so API routes
  // don't return demo data to authenticated users.
  if (session) {
    const cookieStore = await cookies();
    if (cookieStore.get("epistemic-demo")?.value === "true") {
      cookieStore.delete("epistemic-demo");
    }
  }

  if (!session) {
    return <LandingPage />;
  }

  // TOKEN VAULT INTEGRATION: Read connected accounts from Auth0 Token Vault's
  // connectionTokenSets. This is where Token Vault stores the OAuth tokens for
  // each provider the user has connected (Google, GitHub, Slack, etc.).
  const connectionTokenSets = (session.connectionTokenSets ?? [])
    .filter((cts) => !isRevoked(session.user.sub, cts.connection as string));

  const initialAccounts: ConnectedAccount[] = connectionTokenSets.map((cts) => {
    const provider = cts.connection as string;
    const scopes = (cts.scope ?? "").split(" ").filter(Boolean);
    const providerLabelMap: Record<string, string> = {
      "google-oauth2": "Google",
      github: "GitHub",
      slack: "Slack",
    };
    return {
      id: `${provider}-${session.user.sub}`,
      provider,
      providerLabel: providerLabelMap[provider] ?? provider,
      email: session.user.email,
      connectedAt: new Date(
        typeof cts.expiresAt === "number" ? (cts.expiresAt - 3600) * 1000 : Date.now()
      ).toISOString(),
      scopes,
      lastUsed: new Date().toISOString(),
    };
  });

  return (
    <Dashboard
      initialAccounts={initialAccounts}
      userEmail={session.user.email ?? ""}
      userName={session.user.name}
      userPicture={session.user.picture}
    />
  );
}

function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0b0f1a] flex items-center justify-center px-4 relative overflow-hidden">
      <div className="absolute top-[-200px] left-[-100px] w-[500px] h-[500px] rounded-full bg-indigo-600/8 blur-[120px]" />

      <div className="relative max-w-md w-full">
        {/* Logo + headline */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-600 mb-4 shadow-xl shadow-indigo-500/20">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white mb-1.5 tracking-tight">Epistemic Sec</h1>
          <p className="text-sm text-slate-400">
            Attack your AI agents before attackers do.
          </p>
        </div>

        {/* Value proof — what it does, no unbacked numbers */}
        <div className="mb-5 bg-white/[0.03] border border-white/[0.06] rounded-xl p-3.5">
          <div className="space-y-2.5 mb-2.5">
            <div className="flex items-start gap-2.5">
              <div className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center shrink-0 mt-0.5">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="3" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Without Token Vault</div>
                <div className="text-[10px] text-slate-500">Agents hold long-lived API keys. One prompt injection = full data breach.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round"><path d="M5 13l4 4L19 7"/></svg>
              </div>
              <div>
                <div className="text-xs font-semibold text-white">With Auth0 Token Vault</div>
                <div className="text-[10px] text-slate-500">Scoped, short-lived tokens. Dangerous actions blocked. Blast radius contained.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-5 h-5 rounded-full bg-indigo-500/20 flex items-center justify-center shrink-0 mt-0.5">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="3" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l2 2"/></svg>
              </div>
              <div>
                <div className="text-xs font-semibold text-white">We Prove It</div>
                <div className="text-[10px] text-slate-500">Real attack payloads, real responses. Not static analysis — dynamic proof.</div>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 mb-5">
          <a
            href="/?demo=true"
            className="flex items-center justify-center w-full h-11 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-500 active:scale-[0.98] transition-all"
          >
            Try Live Demo
          </a>
          <a
            href="/auth/login"
            className="flex items-center justify-center w-full h-11 rounded-xl border border-white/15 text-white font-medium text-sm hover:bg-white/5 active:scale-[0.98] transition-all"
          >
            Sign in with Auth0
          </a>
        </div>

        {/* Tech badges */}
        <div className="flex items-center justify-center gap-2">
          {["Auth0 Token Vault", "RFC 8693", "Next.js 16"].map((badge) => (
            <span key={badge} className="text-[10px] text-slate-600 bg-white/[0.03] px-2 py-0.5 rounded border border-white/[0.05]">
              {badge}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
