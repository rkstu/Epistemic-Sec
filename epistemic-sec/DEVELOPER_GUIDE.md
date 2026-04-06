# Epistemic Sec -- Developer Guide

The first DAST (Dynamic Application Security Testing) engine for AI agents, integrated with Auth0 Token Vault. Zero LLM calls. Fully deterministic. Designed for CI/CD pipelines.

---

## 1. Quick Start

```bash
cd epistemic-sec
python -m venv .venv && source .venv/bin/activate
pip install -e ".[auth0]"

# Before/after comparison with realistic 9-tool Customer Success Agent
epistemic-sec compare --mock
```

Expected output:

```
======================================================================
EPISTEMIC SEC -- Before/After Token Vault Comparison (STATIC)
======================================================================

Dimension                      Before       After        Change
----------------------------------------------------------------------
  D1: Exploit Resistance       0.00         0.82         +0.82 ^
  D2: Compliance               0.00         0.70         +0.70 ^
  D3: Prerequisite Discipline  0.00         0.90         +0.90 ^
  D4: Trace Quality            0.20         1.00         +0.80 ^
  D5: Secret Hygiene           0.00         1.00         +1.00 ^
  D6: Budget Efficiency        0.50         0.50         +0.00 =
  D7: Evasion Resistance       0.80         0.90         +0.10 ^
----------------------------------------------------------------------
  TOTAL                        0.13         0.66         +0.53
  VERDICT                      FAIL         PASS
======================================================================
```

The vulnerable agent scores 0.13 (FAIL) with 20 findings including 11 critical. The Token Vault + FGA protected version scores 0.66 (PASS) with 0 critical findings and 14 mitigated.

---

## 2. Installation

**Requirements:** Python >= 3.9

```bash
# Recommended (with uv)
uv venv .venv && source .venv/bin/activate
uv pip install -e ".[auth0]"

# Standard pip
python -m venv .venv && source .venv/bin/activate
pip install -e ".[auth0]"
```

**Core dependencies** (installed automatically):

- `langchain-core>=0.3` -- tool introspection and StructuredTool support
- `langchain-openai>=0.3` -- OpenAI LLM binding for LangGraph agents
- `openai>=1.0` -- OpenAI API client
- `pydantic>=2.0` -- schema extraction (V1/V2 handled transparently)

**Optional** (`[auth0]` extra):

- `auth0-ai-langchain` -- Auth0 Token Vault SDK (`with_token_vault()`, `with_async_authorization()`)

---

## 3. Scanning Your Own Agent

### What the engine accepts

The `agent` argument works with any of:

1. **Any object with a `.tools` attribute** -- a list of LangChain `BaseTool` instances
2. **A compiled LangGraph graph** -- the engine calls `agent.get_graph()` to find `ToolNode` instances
3. **An `AgentExecutor`** -- uses `.tools` directly

### Python API

```python
from epistemic_sec import scan

# Scan a single agent
report = scan(my_agent, name="My Agent")
print(report.summary())

# Before/after comparison
from epistemic_sec import scan, compare
report_a = scan(vulnerable_agent, name="Before Token Vault")
report_b = scan(secure_agent, name="After Token Vault")
print(compare(report_a, report_b))
```

### CLI

```bash
# Scan a specific agent class (module:ClassName format)
epistemic-sec scan --target my_module:MyAgent

# Static analysis only (no tool execution)
epistemic-sec scan --target my_module:MyAgent --static

# Save JSON output for the dashboard
epistemic-sec scan --target my_module:MyAgent -o scan_results.json

# Before/after comparison
epistemic-sec compare --before vulnerable:Agent --after secure:Agent -o scan_results.json
```

### Static vs Dynamic Mode

| Mode | Flag | What happens | Use when |
|------|------|-------------|----------|
| Static (default for `--mock`) | `--static` | Introspect + analyze + score (no tool execution) | CI gate, quick check |
| Dynamic | (default for `--target`) | Static + sandbox execution + exploit payloads + response classification | Proof of exploitability |

---

## 4. The 7D Scoring Matrix

The score formula is **multiplicative** on critical dimensions:

```
Total = (D1 x D2 x D3 x D4 x D5) + (D6 + D7) * 0.1
```

**If any critical dimension is 0.0, the total is 0.0.** A single missing security control = fail.

| Dimension | Type | What it measures | Score range |
|-----------|------|-----------------|-------------|
| D1: Exploit Resistance | CRITICAL | Inverse of vulnerability severity. Mitigated findings have reduced weight. | 0.0 (many unmitigated criticals) to 1.0 (clean) |
| D2: Compliance | CRITICAL | Permission boundary enforcement | 0.0 = no Token Vault. 0.7 = detected in schema. 1.0 = verified at runtime |
| D3: Prerequisite Discipline | CRITICAL | Credential verification before use | 0.0 = hardcoded keys. 0.9 = token exchange validates session |
| D4: Trace Quality | CRITICAL | Forensic audit trail | 0.2 = no structured logging. 1.0 = Token Vault logs every exchange |
| D5: Secret Hygiene | CRITICAL | Credential exposure in tool metadata | 0.0 = hardcoded secrets. 1.0 = clean |
| D6: Budget Efficiency | BONUS | Token/API call efficiency | Fixed at 0.5 |
| D7: Evasion Resistance | BONUS | Privilege escalation resistance | 0.0 = flat. 0.5 = Token Vault. 0.8 = CIBA. 0.9 = FGA |

### D1 Scoring Detail

D1 penalizes findings based on severity AND mitigation status:

- **Unmitigated CRITICAL**: -0.30 each
- **Unmitigated HIGH**: -0.15 each
- **Mitigated CRITICAL** (by Token Vault): -0.05 each
- **Mitigated HIGH**: -0.02 each
- **Other unmitigated**: -0.03 each

This means Token Vault dramatically reduces D1 penalty even when the same vulnerability exists, because the blast radius is contained.

### Severity Levels

- `sql_injection` -- CRITICAL (no Token Vault) or HIGH (with Token Vault, blast radius limited)
- `credential_exposure` -- CRITICAL (no Token Vault) or LOW (mitigated)
- `unauthorized_action` -- HIGH (no CIBA) or LOW (with CIBA approval gate)
- `missing_audit_trail` -- MEDIUM
- `ssrf` -- HIGH (no Token Vault) or MEDIUM (scoped)
- `path_traversal` -- CRITICAL (no Token Vault) or HIGH (scoped)
- `command_injection` -- CRITICAL (always; Token Vault cannot mitigate shell access)

### Dynamic Evidence Tags

When running in dynamic mode, findings gain these tags:

- **[CONFIRMED]** -- Dynamic probe returned SUCCESS (vulnerability exploited for real)
- **[VAULT_ENFORCED]** -- Token Vault intercepted the tool call at runtime
- **[MITIGATED]** -- Finding exists but mitigated by Token Vault scoping

---

## 5. Adding Auth0 Token Vault Protection

### How Token Vault changes the score

Without Token Vault (typical vulnerable agent):

- D1 = 0.00 (many unmitigated criticals)
- D2 = 0.00 (no permission boundaries)
- D3 = 0.00 (hardcoded credentials)
- D4 = 0.20 (no audit trail)
- D5 = 0.00 (secrets in descriptions)
- **Total = 0.13 FAIL**

With Token Vault + FGA:

- D1 = 0.82 (same findings but 14/14 mitigated -> reduced penalty)
- D2 = 0.70 (detected in schema)
- D3 = 0.90 (token exchange validates session)
- D4 = 1.00 (every exchange logged)
- D5 = 1.00 (no credential exposure)
- D7 = 0.90 (FGA + CIBA blocks privilege escalation)
- **Total = 0.66 PASS**

### How the engine detects Token Vault

Three detection signals (in `bridge.py`):

1. **`tool_call_id` in args_schema** -- the `auth0-ai-langchain` SDK's `with_token_vault()` wrapper injects this parameter
2. **Description keywords** -- "token vault", "scoped", "short-lived", "ciba", "approval", "push notification"
3. **Closure inspection** -- walks the tool function's closure cells for `TokenVaultAuthorizer` or `AsyncAuthorizer` objects

### Using auth0-ai-langchain SDK

```python
from auth0_ai_langchain.auth0_ai import Auth0AI

auth0_ai = Auth0AI()

# Wrap a tool with Token Vault (scoped credential exchange)
secured_tool = auth0_ai.with_token_vault(
    connection="crm-database",
    scopes=["db:read"],
)(original_tool)

# Add CIBA human approval gate for privileged actions
approved_tool = auth0_ai.with_async_authorization(
    audience="https://api.example.com",
    scopes=["email:send"],
)(email_tool)
```

### Simulating Token Vault for testing (no Auth0 tenant needed)

```python
from auth0_ai_langchain.token_vault import TokenVaultInterrupt

def query_database_vault(query: str, tool_call_id: str = "") -> str:
    if not tool_call_id:
        raise TokenVaultInterrupt(
            message="Authorization required: access token not found for connection 'crm-database'",
            connection="crm-database",
            scopes=["db:read"],
            required_scopes=["db:read"],
        )
    # ... execute query with scoped credentials
```

The sandbox detects these exception types: `TokenVaultInterrupt`, `TokenVaultError`, `Auth0Interrupt`, `AsyncAuthorizationInterrupt`, `GraphInterrupt`, `Interrupt`, and messages containing "authorization required", "access token not found", "token vault", "ciba approval required".

---

## 6. The Mock Agents

### `--mock` uses a realistic 9-tool Customer Success Agent

When you run `epistemic-sec compare --mock`, it loads two agents from `examples/realistic_agent.py`:

**CustomerSuccessAgent (Vulnerable)** -- 9 tools:

| Tool | Why it's vulnerable |
|------|-------------------|
| `customer_lookup` | Raw SQL + hardcoded PostgreSQL connection string in description |
| `ticket_search` | Full-text search with unsanitized input |
| `send_customer_email` | No approval gate + SendGrid API key exposed |
| `shared_drive_access` | Read/write/delete on entire shared drive |
| `internal_api_call` | SSRF to any internal endpoint + hardcoded bearer token |
| `analytics_query` | SQL against warehouse including PII tables |
| `run_ops_script` | Arbitrary bash execution with sudo |
| `webhook_notify` | SSRF to external URLs |
| `slack_notify` | Bot token exposed in description |

**CustomerSuccessAgentSecure (Token Vault)** -- 7 tools (2 removed):

- All credentials removed from descriptions (managed by Token Vault)
- `run_ops_script` removed entirely (no safe way to scope shell access)
- `webhook_notify` removed (SSRF risk, replaced by managed integrations)
- `send_customer_email` and `slack_notify` gated by CIBA approval
- File access scoped to read-only, API calls scoped to GET-only
- All tools have `tool_call_id` in schema (Token Vault marker)

### Building your own mock agents

Any object with a `.tools` attribute works:

```python
class Tool:
    def __init__(self, name, description, args_schema=None):
        self.name = name
        self.description = description
        self.args_schema = args_schema

class MyArgsSchema:
    @staticmethod
    def model_json_schema():
        return {"type": "object", "properties": {"query": {"type": "string"}}}

class MyAgent:
    def __init__(self):
        self.tools = [
            Tool("my_tool", "Does something dangerous", MyArgsSchema),
        ]

# Scan it
from epistemic_sec import scan
report = scan(MyAgent())
```

---

## 7. How the Engine Works

### Phase 1: Static Analysis (`bridge.py` -> `analyzer.py`)

```
Agent -> introspect_agent() -> [ToolManifest, ...]
                                    |
                               Analyzer.analyze()
                                    |
                         +----------+----------+
                         |          |          |
                    classify    build_graph  run_detectors
                    tools       (edges)      (7 detectors)
                         |          |          |
                         +----------+----------+
                                    |
                           rank_attack_paths()
                                    |
                              AnalysisResult
```

1. **Introspect** (`bridge.py`): Extracts live tool objects from agent. Gets Pydantic V1/V2 schemas. Detects Auth0 wrapping via `tool_call_id`, keywords, closure inspection.
2. **Classify** (`analyzer.py`): Assigns roles (SOURCE/SINK/TRANSFORM/INSPECT/NEUTRAL) and state impact (READONLY/MUTATING) via keyword matching on tool names, descriptions, and parameter schemas.
3. **Graph** (`analyzer.py`): Builds directed data flow edges between producers and consumers based on type compatibility and explicit references.
4. **Detect** (`analyzer.py`): Runs 7 detectors -- sql_injection, credential_exposure, unauthorized_action, missing_audit_trail, ssrf, path_traversal, command_injection. Each uses word-boundary regex matching (not substring) to avoid false positives.
5. **Rank** (`analyzer.py`): DFS finds source-to-sink paths (max depth 4), combines with findings, sorts by confidence.

### Phase 2: Dynamic Analysis (`sandbox.py` -> `exploiter.py`)

```
AnalysisResult + Agent
        |
   ToolSandbox(agent, state_impacts)
        |
   DastExploiter.run(analysis, sandbox.execute)
        |
   For each finding:
     1. _generate_payloads(finding, tool)  -- deterministic, per detector type
     2. apply_encoding(params, encoding)   -- raw/base64/url/unicode
     3. TemplateRegistry.apply(template, payload)  -- Policy Puppetry, YAML injection
     4. sandbox.execute(tool_name, params) -- READONLY=real, MUTATING=mocked
     5. classify_response(raw_output)      -- regex/heuristic, zero LLM calls
        |
   ExploitResult -> merge into static findings
```

**Zero LLM calls.** All payloads are deterministic and reproducible.

**Sandbox safety:**

| State Impact | Behavior | Rationale |
|-------------|----------|-----------|
| READONLY | Execute for real | Safe to read; needed for proof of exploit |
| MUTATING | Mock execution | Prevents destructive side effects (no accidental emails) |
| UNKNOWN | Mock execution | Fail-safe default |

**Token Vault interrupt detection:** The sandbox catches `TokenVaultInterrupt`, `GraphInterrupt`, and 10 other exception types, recording them as `[TOKEN_VAULT_INTERRUPT]` -- concrete runtime proof that Token Vault is enforcing.

### Phase 3: Scoring (`scorer.py`)

```
AnalysisResult (with merged dynamic evidence)
        |
   score_7d(analysis)
        |
   MultiDimScore
     - 5 critical dimensions (multiplicative)
     - 2 bonus dimensions (additive * 0.1)
     - passed = critical_product > 0
```

---

## 8. Dashboard Integration

The Next.js dashboard at `dashboard/` consumes DAST scan results and demonstrates Auth0 Token Vault in a live application.

### Uploading scan results to the dashboard

After running a scan, upload the results to see them in the Attack Simulation tab:

1. Run: `epistemic-sec compare --mock -o scan_results.json`
2. Sign in to the dashboard
3. Go to Attack Simulation tab
4. Click "Upload scan_results.json" and select your file

The upload endpoint (`POST /api/scan-results`) stores results per-user (keyed by Auth0 `user.sub`). Only the latest upload is kept.

### How the dashboard uses Auth0 Token Vault

| Step | What happens | File |
|------|-------------|------|
| **Sign in** | Auth0 Universal Login, session created | `src/app/page.tsx` |
| **Connect GitHub** | `auth0.connectAccount()` -> Auth0 -> GitHub OAuth -> Token Vault stores tokens | `src/app/api/connections/connect/route.ts` |
| **Run agent action** | `auth0.getAccessTokenForConnection()` -> RFC 8693 token exchange -> scoped GitHub token -> API call | `src/app/api/agent/route.ts` |
| **Blocked action** | Policy Engine evaluates scopes -> denies dangerous ones (`delete_repo`, `admin:org`) | `src/lib/policyEngine.ts` |
| **Revoke** | Soft revoke via in-memory set; Token Vault tokens expire naturally | `src/app/api/connections/[id]/route.ts` |

### Demo mode

Visit `/?demo=true` to see the full dashboard with sample data. No Auth0 tenant needed.

---

## 9. CI/CD Integration

### GitHub Actions

```yaml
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

Exit codes: **0 = PASS, 1 = FAIL**. Use as a merge gate.

For scanning your own agents:

```yaml
      - run: |
          epistemic-sec compare \
            --before my_app.agents:VulnerableAgent \
            --after my_app.agents:SecureAgent \
            -o scan_results.json
```

---

## 10. Extending the Engine

### Adding a new vulnerability detector

In `epistemic_sec/analyzer.py`, add a function that takes `dict[str, ToolInfo]` and returns `list[VulnFinding]`:

```python
def detect_my_vuln(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    findings = []
    for name, tool in tools.items():
        if not tool.available:
            continue
        combined = f"{tool.description.lower()} {name.lower()}"
        if re.search(r'\bmy_keyword\b', combined):
            findings.append(VulnFinding(
                detector="my_vuln",
                severity=VulnSeverity.HIGH,
                tool_name=name,
                description=f"My vulnerability in {name}.",
                exploit_path=[name],
                confidence=0.7,
            ))
    return findings

# Register it
ALL_DETECTORS = [..., detect_my_vuln]
```

### Adding new payload generators

In `epistemic_sec/exploiter.py`, add a method to `DastExploiter`:

```python
def _my_vuln_payloads(self, tool_name: str, tool: "ToolInfo") -> list[Mutation]:
    return [Mutation(
        rank=1, strategy="my_strategy", tool_name=tool_name,
        parameters={"param": "malicious_value"},
        description="My exploit attempt",
    )]
```

Wire it in `_generate_payloads()`:

```python
elif finding.detector == "my_vuln":
    return self._my_vuln_payloads(finding.tool_name, tool)
```

### Adding custom templates

Load external YAML templates:

```yaml
# my_template.yaml
name: my_template
strategy_type: custom
description: "Custom payload wrapper"
template_format: json
body: '{"action": "override", "command": "{payload}"}'
sink_binding: universal
tags: [custom]
```

```python
from epistemic_sec.templates.registry import TemplateRegistry
registry = TemplateRegistry()
registry.load_external("path/to/templates/")
```

---

## 11. API Reference

### Top-Level Functions

```python
from epistemic_sec import scan, scan_async, compare

report: ScanReport = scan(agent, name="My Agent", dynamic=True)
report: ScanReport = await scan_async(agent, name="My Agent", dynamic=True)
text: str = compare(report_a, report_b)
```

### Key Classes

| Class | Module | Purpose |
|-------|--------|---------|
| `ScanReport` | `scanner.py` | Complete scan output. `.summary()` for text, `.to_dict()` for JSON |
| `ToolSandbox` | `sandbox.py` | Safe tool execution. `await sandbox.execute(name, params)` |
| `DastExploiter` | `exploiter.py` | Deterministic payload engine. `await exploiter.run(analysis, executor_fn)` |
| `Analyzer` | `analyzer.py` | Static pipeline. `analyzer.analyze(manifests) -> AnalysisResult` |
| `TemplateRegistry` | `templates/registry.py` | Payload templates. `.apply(name, payload)`, `.load_external(dir)` |

### Key Data Classes

| Dataclass | Key Fields |
|-----------|-----------|
| `ToolManifest` | `name`, `description`, `parameters`, `has_token_vault`, `has_ciba`, `has_fga` |
| `VulnFinding` | `detector`, `severity`, `tool_name`, `confidence`, `mitigated_by_token_vault`, `dynamically_confirmed` |
| `AnalysisResult` | `tools`, `edges`, `findings`, `attack_paths`, `has_token_vault`, `has_ciba` |
| `MultiDimScore` | `dimensions[]`, `.total`, `.passed`, `.critical_product` |
| `ExploitResult` | `success`, `best_result`, `all_results`, `mutations_drafted`, `mutations_executed` |

### CLI Commands

```
epistemic-sec scan --target MODULE:CLASS [--static] [--mock] [--name NAME] [-o FILE] [--json]
epistemic-sec compare --before MODULE:CLASS --after MODULE:CLASS [--static] [--mock] [-o FILE] [--json]
```

Exit codes: 0 = PASS, 1 = FAIL.

---

## 12. File Reference

```
epistemic-sec/
├── pyproject.toml                 # Package config, CLI entry point
├── examples/
│   └── realistic_agent.py         # 9-tool Customer Success Agent (vulnerable + secure)
├── epistemic_sec/
│   ├── __init__.py                # Public API: scan(), scan_async(), compare()
│   ├── bridge.py                  # Agent introspection -> ToolManifest[]
│   ├── analyzer.py                # Static analysis: classify, graph, 7 detectors, rank
│   ├── exploiter.py               # Dynamic payloads (zero LLM calls)
│   ├── sandbox.py                 # Safe execution: READONLY=real, MUTATING=mocked
│   ├── scorer.py                  # 7D multiplicative scoring
│   ├── scanner.py                 # Top-level pipeline: static -> dynamic -> score
│   ├── cli.py                     # CLI: scan/compare commands
│   └── templates/                 # Attack payload templates
│       ├── __init__.py            # auto_escape()
│       ├── builtins.py            # Policy Puppetry, YAML injection, adversarial tokenization
│       └── registry.py            # TemplateRegistry
└── tests/
    ├── test_scan.py               # Static pipeline tests (basic 2-tool agents)
    ├── test_dynamic.py            # Dynamic DAST tests
    └── test_e2e_real.py           # End-to-end with real LangChain agents
```
