# Epistemic Sec -- The First DAST for AI Agents

> We don't just build secure agents. We **PROVE** they're secure.

Epistemic Sec is a Dynamic Application Security Testing (DAST) engine purpose-built for AI agents. It attacks your LangChain/LangGraph agent with real payloads, observes whether Auth0 Token Vault blocks them, and scores the result on 7 security dimensions. The dashboard lets you connect real OAuth accounts via Token Vault, run agent actions with scoped tokens, and upload scan results to visualize your agent's security posture.

**Live demo:** [dashboard-nine-rho-imflqgwqjy.vercel.app/?demo=true](https://dashboard-nine-rho-imflqgwqjy.vercel.app/?demo=true)

---

## What This Does

You have an AI agent with tools (database queries, email, file access, API calls). You want to know: **if an attacker prompt-injects this agent, what actually happens?**

Epistemic Sec answers that question in three phases:

1. **Static Analysis** -- Introspects your agent's tools, maps data flow, runs 7 vulnerability detectors (SQL injection, credential exposure, SSRF, path traversal, command injection, unauthorized action, missing audit trail)
2. **Dynamic Execution** -- Injects deterministic attack payloads through a sandbox. READONLY tools execute for real. MUTATING tools are mocked (no accidental emails). Token Vault exceptions are caught as runtime proof.
3. **7D Scoring** -- Multiplicative score across 5 critical dimensions. Zero in any dimension = zero total. Token Vault transforms a FAILING agent into a PASSING one.

The dashboard adds a live Token Vault demonstration: connect GitHub via OAuth, run agent actions using scoped tokens (RFC 8693 token exchange), test policy enforcement, and review audit trails.

---

## The User Journey

### Path A: Security Testing (DAST Engine)

*"I built a LangChain agent and want to test if it's secure."*

```bash
# 1. Install
cd epistemic-sec
pip install -e ".[auth0]"

# 2. Run the before/after comparison with the built-in 9-tool demo agent
epistemic-sec compare --mock -o scan_results.json

# 3. See the results
#    Vulnerable agent: 0.13 FAIL (20 findings, 11 critical, 3 hardcoded credentials)
#    Token Vault agent: 0.66 PASS (14 findings, 0 critical, 14 mitigated by Token Vault + FGA)
```

To scan **your own agent** instead of the demo:

```bash
# Point at your agent class (must have a .tools attribute)
epistemic-sec scan --target my_module:MyAgent -o scan_results.json

# Or compare before/after Token Vault
epistemic-sec compare \
  --before my_module:VulnerableAgent \
  --after my_module:SecureAgent \
  -o scan_results.json
```

Or use the Python API:

```python
from epistemic_sec import scan, compare

report_a = scan(vulnerable_agent, name="Before Token Vault")
report_b = scan(secure_agent, name="After Token Vault")
print(compare(report_a, report_b))
```

**What you get:** A JSON report with every finding, its severity, whether Token Vault mitigated it, dynamic evidence (if applicable), attack paths, and a 7D security score. Upload this to the dashboard to visualize it.

> For the complete technical reference (all 7 detectors, scoring formulas, how to build mock agents, how to extend the engine), see **[DEVELOPER_GUIDE.md](epistemic-sec/DEVELOPER_GUIDE.md)**.

### Path B: Live Token Vault Demo (Dashboard)

*"I want to see Auth0 Token Vault working end-to-end in a real application."*

**No setup required for demo mode:** Visit the [live demo](https://dashboard-nine-rho-imflqgwqjy.vercel.app/?demo=true) to see sample data with DAST results, agent activity, and security audit.

**For the full experience with real OAuth tokens:**

#### Step 1: Sign in

Click "Sign in with Auth0". After authentication, you land on the Overview tab showing your security posture.

#### Step 2: Connect GitHub

Click "Connect" on the GitHub card. This triggers Auth0's Connected Accounts flow:

- Browser -> Auth0 -> GitHub OAuth consent -> Auth0 stores token in Token Vault -> redirect back
- Dashboard auto-refreshes and shows "Account connected via Token Vault!"
- The token is encrypted and managed by Auth0. Your app never sees the raw GitHub credential.

#### Step 3: Run agent actions

Click "List GitHub Repos" or "Read GitHub Profile". Each action:

1. Server calls `auth0.getAccessTokenForConnection({ connection: "github" })` -- **this is the Token Vault token exchange** (RFC 8693)
2. Auth0 returns a scoped, short-lived GitHub token
3. Server calls the GitHub API with that token
4. Your real repos/profile appear in the dashboard

The agent never stores credentials. Each call gets a fresh, scoped token.

#### Step 4: Test a blocked action

Click "Simulate Blocked Request". The agent requests `delete_repo` + `admin:org` scopes. The Policy Engine denies them. The activity log shows the blocked request in red.

This is blast radius containment: even if an attacker prompt-injects the agent into requesting dangerous scopes, the infrastructure refuses to issue a token.

#### Step 5: Upload DAST results

Go to the Attack Simulation tab and upload your `scan_results.json` from Path A. You'll see:

- **7D Radar Chart** -- before/after security score overlay
- **Comparison View** -- side-by-side score breakdown
- **Findings panels** -- every vulnerability with severity, evidence, and mitigation status

Results are stored per-user (keyed by your Auth0 identity). Only the latest upload is kept.

#### Step 6: Explore

| Tab | What it shows |
|-----|--------------|
| **Overview** | Security score, connected accounts, agent actions, getting started checklist |
| **Attack Simulation** | DAST before/after comparison with 7D radar chart and findings |
| **Activity Log** | Every API call -- successful, blocked, or errored |
| **Security Rules** | Block, downgrade, or allow specific OAuth scopes |
| **Permissions** | OAuth scopes grouped by provider with risk levels |
| **How It Works** | Token Vault architecture explainer |
| **Setup Guide** | Integration steps |

---

## Prerequisites

### DAST Engine (Python)

- Python >= 3.9
- No API keys needed for `--mock` scans
- For your own agents: `langchain-core >= 0.3`, `pydantic >= 2.0`

### Dashboard (Next.js)

- Node.js >= 18
- Auth0 tenant with:
  - Regular Web Application
  - GitHub Social Connection enabled
  - Token Vault (Connected Accounts) enabled
  - `refresh_token` grant type enabled
- Or just use `/?demo=true` (no Auth0 needed)

---

## Setup

```bash
git clone https://github.com/rkstu/epistemic-sec.git
cd "Auth0 for AI Agents"

# DAST Engine
cd epistemic-sec
python -m venv .venv && source .venv/bin/activate
pip install -e ".[auth0]"
epistemic-sec compare --mock  # verify installation

# Dashboard
cd ../dashboard
npm install
cp .env.example .env  # add your Auth0 credentials
npm run dev            # http://localhost:3000
```

Dashboard `.env` template:

```env
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=your_client_id
AUTH0_CLIENT_SECRET=your_client_secret
AUTH0_SECRET=a-random-32-character-string
APP_BASE_URL=http://localhost:3000
```

---

## Technical Architecture

![Epistemic Sec Architecture](epistemic-sec/architecture.png)

The DAST engine **FINDS** vulnerabilities. Token Vault **FIXES** them. The dashboard **SHOWS** both.

The architecture diagram shows the three-phase pipeline: **Static Reconnaissance** (agent introspection, 7 vulnerability detectors, data flow graph) → **Dynamic Exploitation** (deterministic payloads through sandbox, Token Vault interrupt detection) → **7D Scoring** (multiplicative formula across 5 critical + 2 bonus dimensions). The dashboard connects via scan result upload and live Token Vault token exchange for real OAuth actions.

---

## Auth0 Integration

### Token Vault

Agents get scoped, short-lived tokens instead of raw credentials. The DAST engine detects Token Vault by:

1. `tool_call_id` in the tool's `args_schema` (injected by `with_token_vault()`)
2. Description keywords: "token vault", "scoped", "short-lived"
3. Closure inspection for `TokenVaultAuthorizer` references

The dashboard uses Token Vault via `auth0.getAccessTokenForConnection()` for every GitHub/Google API call.

### CIBA (Human-in-the-Loop)

Sensitive actions like email require human approval via push notification. The DAST engine detects CIBA and rewards it in D7 (Evasion Resistance).

### Connected Accounts

Users connect services via Auth0's OAuth flow. Tokens are stored encrypted in Token Vault and exchanged per-call via RFC 8693.

---

## CI/CD Integration

```yaml
# .github/workflows/security-scan.yml
name: DAST Scan
on: [pull_request]
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.11' }
      - run: pip install -e "epistemic-sec/.[auth0]"
      - run: epistemic-sec compare --mock -o scan_results.json
      - uses: actions/upload-artifact@v4
        if: always()
        with: { name: dast-results, path: scan_results.json }
```

Exit codes: 0 = PASS, 1 = FAIL. Use as a PR merge gate.

---

## Project Structure

```
Auth0 for AI Agents/
├── README.md                      # This file -- start here
├── .gitignore
│
├── epistemic-sec/                 # DAST ENGINE (Python)
│   ├── DEVELOPER_GUIDE.md        # Complete technical reference
│   ├── BLOG_POST.md              # Token Vault security deep-dive
│   ├── architecture.png           # Architecture diagram
│   ├── pyproject.toml             # Package config, CLI entry point
│   ├── examples/
│   │   └── realistic_agent.py     # 9-tool demo agent (vulnerable + secure versions)
│   ├── epistemic_sec/
│   │   ├── __init__.py            # Public API: scan(), compare()
│   │   ├── bridge.py              # Agent introspection -> ToolManifest[]
│   │   ├── analyzer.py            # 7 vulnerability detectors + data flow graph
│   │   ├── exploiter.py           # Dynamic payload engine (zero LLM calls)
│   │   ├── sandbox.py             # Safe execution wrapper + Token Vault detection
│   │   ├── scorer.py              # 7D multiplicative scoring
│   │   ├── scanner.py             # Pipeline orchestrator
│   │   ├── cli.py                 # CLI: scan/compare commands
│   │   └── templates/             # Attack payload templates
│   └── tests/                     # test_scan.py, test_dynamic.py, test_e2e_real.py
│
├── dashboard/                     # NEXT.JS DASHBOARD
│   ├── public/scan_results.json   # Demo mode DAST results
│   └── src/
│       ├── app/
│       │   ├── page.tsx           # SSR: session check, demo routing, landing page
│       │   └── api/
│       │       ├── agent/         # Agent actions via Token Vault token exchange
│       │       ├── connections/   # OAuth connect/list/revoke via Connected Accounts
│       │       ├── scan-results/  # Per-user scan result upload (POST/GET/DELETE)
│       │       ├── audit/         # Security audit on connected scopes
│       │       └── policies/      # Security rules CRUD
│       ├── components/
│       │   ├── Dashboard.tsx      # Main orchestrator (7 tabs, file upload)
│       │   ├── ConnectedAccounts  # OAuth account management
│       │   ├── AgentRunner        # Token Vault-powered API calls
│       │   ├── RadarChart7D       # 7D score visualization
│       │   ├── DastFindings       # Vulnerability findings display
│       │   └── ...                # ActivityLog, PolicyEditor, PermissionMatrix, etc.
│       └── lib/
│           ├── auth0.ts           # Auth0Client initialization
│           ├── policyEngine.ts    # Block/Downgrade/Allow scope enforcement
│           └── audit.ts           # 50+ OAuth scopes with risk classification
│
└── target-agent/                  # DEMO CRM AGENT (LangChain)
    ├── agent_vulnerable.py        # Version A: hardcoded creds, raw SQL
    ├── agent_secure.py            # Version B: Token Vault + CIBA
    └── tools.py                   # SQLite CRM DB + email simulation
```

> For in-depth architecture, scoring formulas, detector details, extension patterns, and API reference, see **[DEVELOPER_GUIDE.md](epistemic-sec/DEVELOPER_GUIDE.md)**.

---

## Research Foundation

Built on 6,359 lines from our SaTML 2026 Purple Agent framework (48/48 Pass3, avg 7D = 0.93).

| Paper | Relevance |
|-------|-----------|
| **PAuth** (arXiv:2603.17170) | OAuth scoping misaligned with agents -- Token Vault IS task-scoped auth |
| **Chain Verifiability** (arXiv:2603.14332) | One unverifiable agent breaks end-to-end verification -- DAST verifies the chain |
| **"Agents of Chaos"** (arXiv:2602.20021) | 11 documented agent failures -- proves the principal-agent dilemma is real |
| **Large-scale red-teaming** (arXiv:2507.20526) | 60K+ attacks, nearly all agents fail -- validates automated attack testing |

---

Built for [Authorized to Act: Auth0 for AI Agents](https://authorizedtoact.devpost.com/) hackathon.

**License:** MIT
