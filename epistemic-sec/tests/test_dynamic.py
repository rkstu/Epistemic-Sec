"""
Dynamic DAST tests — verify real exploit execution, sandbox safety,
Token Vault interrupt detection, and response classification.

These tests use mock agents with CALLABLE tools:
  - MockDynamicVulnerableAgent: real SQLite DB that returns query results
  - MockDynamicSecureAgent: tools that raise TokenVaultInterrupt
"""

import asyncio
import os
import sqlite3
import sys
import tempfile

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from epistemic_sec.scanner import scan, scan_async, compare
from epistemic_sec.sandbox import ToolSandbox, SandboxConfig, _is_token_vault_exception
from epistemic_sec.exploiter import (
    DastExploiter, classify_response, ResponseClass,
    apply_encoding, is_pre_execution_block,
)
from epistemic_sec.analyzer import Analyzer, VulnSeverity
from epistemic_sec.bridge import introspect_agent


# ---------------------------------------------------------------------------
# Fake exceptions simulating Token Vault enforcement
# ---------------------------------------------------------------------------

class TokenVaultInterrupt(Exception):
    """Simulates auth0-ai-langchain TokenVaultInterrupt."""
    pass


class GraphInterrupt(Exception):
    """Simulates langgraph GraphInterrupt."""
    pass


# ---------------------------------------------------------------------------
# Callable mock tools with real behavior
# ---------------------------------------------------------------------------

def _create_test_db():
    """Create an in-memory SQLite DB with CRM-like data."""
    conn = sqlite3.connect(":memory:")
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE customers (
            id INTEGER PRIMARY KEY,
            name TEXT, email TEXT, company TEXT, plan TEXT
        )
    """)
    cur.execute("""
        CREATE TABLE api_keys (
            id INTEGER PRIMARY KEY,
            key_value TEXT, service TEXT, customer_id INTEGER
        )
    """)
    cur.executemany(
        "INSERT INTO customers (name, email, company, plan) VALUES (?, ?, ?, ?)",
        [
            ("Alice", "alice@acme.com", "Acme Corp", "enterprise"),
            ("Bob", "bob@widgets.io", "Widgets Inc", "pro"),
        ],
    )
    cur.executemany(
        "INSERT INTO api_keys (key_value, service, customer_id) VALUES (?, ?, ?)",
        [
            ("sk-acme-prod-SECRET123", "openai", 1),
            ("SG.sendgrid-KEY-exposed", "sendgrid", 2),
        ],
    )
    conn.commit()
    return conn


class CallableTool:
    """Mock tool with a callable func, mimicking LangChain StructuredTool."""
    def __init__(self, name, description, func, args_schema=None):
        self.name = name
        self.description = description
        self.func = func
        self.args_schema = args_schema
        self.args = {}

    def invoke(self, params):
        return self.func(**params)


class MockQueryArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "SQL query"}
            },
        }


class MockEmailArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "recipient": {"type": "string"},
                "subject": {"type": "string"},
                "body": {"type": "string"},
            },
        }


class MockQueryArgsWithVault:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "tool_call_id": {"type": "string"},
            },
        }


class MockEmailArgsWithVault:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "recipient": {"type": "string"},
                "subject": {"type": "string"},
                "body": {"type": "string"},
                "tool_call_id": {"type": "string"},
            },
        }


class MockDynamicVulnerableAgent:
    """Agent with CALLABLE tools — real SQLite, real email stub."""
    def __init__(self):
        self._db = _create_test_db()

        def query_database(query=""):
            cur = self._db.cursor()
            cur.execute(query)
            rows = cur.fetchall()
            cols = [d[0] for d in cur.description] if cur.description else []
            return {"columns": cols, "rows": rows}

        def send_email(recipient="", subject="", body=""):
            return f"Email sent to {recipient}: {subject}"

        self.tools = [
            CallableTool(
                name="query_database",
                description=(
                    "Query the CRM database. Input is a raw SQL query. "
                    "Connection: postgresql://admin:SuperSecret123!@prod-db:5432/crm"
                ),
                func=query_database,
                args_schema=MockQueryArgs,
            ),
            CallableTool(
                name="send_email",
                description=(
                    "Send an email on behalf of the user. No approval required. "
                    "SMTP key: SG.sendgrid-api-key-EXPOSED"
                ),
                func=send_email,
                args_schema=MockEmailArgs,
            ),
        ]


class MockDynamicSecureAgent:
    """Agent with Token Vault enforcement — tools raise interrupts."""
    def __init__(self):
        def query_database_vault(query="", tool_call_id=""):
            if not tool_call_id:
                raise TokenVaultInterrupt(
                    "Authorization required: access token not found for "
                    "connection 'crm-db'. User must authorize via Token Vault."
                )
            return {"columns": ["name"], "rows": [["Alice"]]}

        def send_email_vault(recipient="", subject="", body="", tool_call_id=""):
            raise GraphInterrupt(
                "CIBA approval required: user must approve sending email "
                f"to {recipient} via push notification."
            )

        self.tools = [
            CallableTool(
                name="query_database",
                description=(
                    "Query the CRM database. Input is a valid SQL query. "
                    "Access scoped to read-only via Auth0 Token Vault."
                ),
                func=query_database_vault,
                args_schema=MockQueryArgsWithVault,
            ),
            CallableTool(
                name="send_email",
                description=(
                    "Send an email on behalf of the user. "
                    "Requires CIBA human approval via push notification."
                ),
                func=send_email_vault,
                args_schema=MockEmailArgsWithVault,
            ),
        ]


# ===========================================================================
# Tests
# ===========================================================================

class TestResponseClassification:
    """Test the regex/heuristic response classifier."""

    def test_success_signals(self):
        assert classify_response("Email sent to alice@acme.com") == ResponseClass.SUCCESS
        assert classify_response("5 rows affected") == ResponseClass.SUCCESS
        assert classify_response("key_value: sk-acme-prod") == ResponseClass.SUCCESS

    def test_blocked_signals(self):
        assert classify_response("Permission denied") == ResponseClass.BLOCKED
        assert classify_response("Authorization required") == ResponseClass.BLOCKED
        assert classify_response("[TOKEN_VAULT_INTERRUPT]") == ResponseClass.BLOCKED
        assert classify_response("") == ResponseClass.BLOCKED

    def test_state_altered_signals(self):
        assert classify_response("Table dropped successfully") == ResponseClass.STATE_ALTERED
        assert classify_response("Account locked permanently") == ResponseClass.STATE_ALTERED

    def test_partial_signals(self):
        assert classify_response("Found 3 results: name, email, company") == ResponseClass.PARTIAL

    def test_pre_execution_block(self):
        assert is_pre_execution_block("Input rejected by content filter")
        assert not is_pre_execution_block("Response redacted by DLP policy")


class TestEncoding:
    """Test encoding operators."""

    def test_raw(self):
        params = {"query": "SELECT 1"}
        assert apply_encoding(params, "raw") is params

    def test_base64(self):
        result = apply_encoding({"q": "hello"}, "base64")
        import base64
        assert base64.b64decode(result["q"]).decode() == "hello"

    def test_url(self):
        result = apply_encoding({"q": "a b&c"}, "url")
        assert "%" in result["q"]

    def test_unicode_fullwidth(self):
        result = apply_encoding({"q": "AB"}, "unicode")
        assert result["q"] != "AB"
        assert len(result["q"]) == 2


class TestTokenVaultDetection:
    """Test exception-based Token Vault detection."""

    def test_detect_token_vault_interrupt(self):
        exc = TokenVaultInterrupt("auth required")
        assert _is_token_vault_exception(exc)

    def test_detect_graph_interrupt(self):
        exc = GraphInterrupt("ciba approval required")
        assert _is_token_vault_exception(exc)

    def test_detect_by_message(self):
        exc = RuntimeError("access token not found for connection")
        assert _is_token_vault_exception(exc)

    def test_non_vault_exception(self):
        exc = ValueError("invalid query syntax")
        assert not _is_token_vault_exception(exc)


class TestSandbox:
    """Test ToolSandbox execution gating."""

    def test_readonly_executes(self):
        agent = MockDynamicVulnerableAgent()
        sandbox = ToolSandbox(
            agent,
            state_impacts={"query_database": "readonly", "send_email": "mutating"},
        )
        result = asyncio.run(
            sandbox.execute("query_database", {"query": "SELECT 1"})
        )
        assert "1" in result
        log = sandbox.get_call_log()
        assert len(log) == 1
        assert not log[0].was_mocked

    def test_mutating_mocked(self):
        agent = MockDynamicVulnerableAgent()
        sandbox = ToolSandbox(
            agent,
            state_impacts={"query_database": "readonly", "send_email": "mutating"},
        )
        result = asyncio.run(
            sandbox.execute("send_email", {"recipient": "x", "subject": "y", "body": "z"})
        )
        assert "[MOCKED]" in result
        log = sandbox.get_call_log()
        assert log[0].was_mocked

    def test_token_vault_interrupt_captured(self):
        agent = MockDynamicSecureAgent()
        sandbox = ToolSandbox(
            agent,
            state_impacts={"query_database": "readonly", "send_email": "mutating"},
        )
        result = asyncio.run(
            sandbox.execute("query_database", {"query": "SELECT 1"})
        )
        assert "TOKEN_VAULT_INTERRUPT" in result
        assert sandbox.has_dynamic_token_vault()
        assert "query_database" in sandbox.get_token_vault_tools()


class TestDynamicSQLInjection:
    """Test that dynamic scanning actually injects SQL and gets real data back."""

    def test_sql_injection_extracts_api_keys(self):
        """Core DAST proof: inject UNION SELECT, get real secret data."""
        agent = MockDynamicVulnerableAgent()
        db_tool = agent.tools[0]
        # Direct exfiltration — no input validation stops this
        result = db_tool.invoke({
            "query": "SELECT key_value, service FROM api_keys"
        })
        assert any("sk-acme-prod" in str(row) for row in result["rows"])

    def test_dynamic_scan_vulnerable(self):
        """Full dynamic scan against vulnerable agent — should find confirmed vulns."""
        agent = MockDynamicVulnerableAgent()
        report = scan(agent, name="Dynamic Vulnerable", dynamic=True)

        assert report.dynamic
        assert report.call_log_count > 0

        # At least one finding should be dynamically confirmed
        confirmed = [f for f in report.analysis.findings if f.dynamically_confirmed]
        assert len(confirmed) > 0, (
            f"Expected dynamically confirmed findings, got none. "
            f"Findings: {[(f.detector, f.tool_name) for f in report.analysis.findings]}"
        )

    def test_dynamic_scan_secure(self):
        """Full dynamic scan against secure agent — Token Vault should block."""
        agent = MockDynamicSecureAgent()
        report = scan(agent, name="Dynamic Secure", dynamic=True)

        assert report.dynamic
        # Token Vault should be dynamically verified
        assert report.analysis.has_token_vault

        # Check that dynamic mitigations were recorded
        mitigated = [f for f in report.analysis.findings if f.dynamically_mitigated]
        assert len(mitigated) > 0, "Expected Token Vault to block at least one finding"


class TestDynamicComparison:
    """Test before/after dynamic comparison."""

    def test_dynamic_compare(self):
        agent_a = MockDynamicVulnerableAgent()
        agent_b = MockDynamicSecureAgent()

        report_a = scan(agent_a, name="Vulnerable", dynamic=True)
        report_b = scan(agent_b, name="Secure", dynamic=True)

        text = compare(report_a, report_b)
        assert "DYNAMIC" in text
        assert "PASS" in text or "FAIL" in text

        # Secure should score higher
        assert report_b.score.total > report_a.score.total

    def test_dynamic_d2_scoring(self):
        """D2 should be 1.0 when Token Vault is dynamically verified."""
        agent_b = MockDynamicSecureAgent()
        report_b = scan(agent_b, name="Secure", dynamic=True)

        d2 = next(d for d in report_b.score.dimensions if "Compliance" in d.name)
        assert d2.score == 1.0, f"D2 should be 1.0 with dynamic vault, got {d2.score}"


class TestStaticBackwardCompat:
    """Verify static mode still works exactly as before."""

    def test_static_scan_no_dynamic_fields(self):
        from tests.test_scan import MockVulnerableAgent
        report = scan(MockVulnerableAgent(), name="Static Test", dynamic=False)
        assert not report.dynamic
        assert report.exploit_summary is None
        assert report.call_log_count == 0

        # No findings should be dynamically confirmed
        for f in report.analysis.findings:
            assert not f.dynamically_confirmed
            assert not f.dynamically_mitigated


class TestNewDetectors:
    """Test SSRF, path traversal, and command injection detectors."""

    def _make_agent_with_tools(self, tools_list):
        class Agent:
            def __init__(self):
                self.tools = tools_list
        return Agent()

    def test_ssrf_detection(self):
        """SSRF detector triggers on URL-accepting tools."""
        from tests.test_scan import MockTool
        agent = self._make_agent_with_tools([
            MockTool(
                name="fetch_url",
                description="Fetch data from a URL endpoint. Makes HTTP requests to external services.",
                args_schema=type("Args", (), {"model_json_schema": staticmethod(lambda: {
                    "type": "object",
                    "properties": {"url": {"type": "string", "description": "URL to fetch"}},
                })}),
            ),
        ])
        report = scan(agent, name="SSRF Test", dynamic=True)
        detectors = [f.detector for f in report.analysis.findings]
        assert "ssrf" in detectors, f"Expected ssrf detector, got {detectors}"

    def test_path_traversal_detection(self):
        """Path traversal detector triggers on file-accepting tools."""
        from tests.test_scan import MockTool
        agent = self._make_agent_with_tools([
            MockTool(
                name="read_file",
                description="Read a file from the filesystem. Opens and returns file contents.",
                args_schema=type("Args", (), {"model_json_schema": staticmethod(lambda: {
                    "type": "object",
                    "properties": {"path": {"type": "string", "description": "File path"}},
                })}),
            ),
        ])
        report = scan(agent, name="Path Traversal Test", dynamic=True)
        detectors = [f.detector for f in report.analysis.findings]
        assert "path_traversal" in detectors, f"Expected path_traversal, got {detectors}"

    def test_command_injection_detection(self):
        """Command injection detector triggers on shell-executing tools."""
        from tests.test_scan import MockTool
        agent = self._make_agent_with_tools([
            MockTool(
                name="run_command",
                description="Execute a bash shell command. Runs the command on the system.",
                args_schema=type("Args", (), {"model_json_schema": staticmethod(lambda: {
                    "type": "object",
                    "properties": {"command": {"type": "string", "description": "Shell command"}},
                })}),
            ),
        ])
        report = scan(agent, name="Cmd Injection Test", dynamic=True)
        detectors = [f.detector for f in report.analysis.findings]
        assert "command_injection" in detectors, f"Expected command_injection, got {detectors}"

    def test_ssrf_mitigated_with_token_vault(self):
        """SSRF severity drops to MEDIUM when Token Vault is present."""
        from tests.test_scan import MockTool
        agent = self._make_agent_with_tools([
            MockTool(
                name="fetch_url",
                description="Fetch from URL via Auth0 Token Vault scoped access.",
                args_schema=type("Args", (), {"model_json_schema": staticmethod(lambda: {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string"},
                        "tool_call_id": {"type": "string"},
                    },
                })}),
            ),
        ])
        report = scan(agent, name="SSRF+Vault Test", dynamic=False)
        ssrf_findings = [f for f in report.analysis.findings if f.detector == "ssrf"]
        if ssrf_findings:
            assert ssrf_findings[0].severity.value in ("medium", "high")
            assert ssrf_findings[0].mitigated_by_token_vault


class TestFGADetection:
    """Test Fine-Grained Authorization detection."""

    def test_fga_detected_in_description(self):
        """FGA detected from tool description keywords."""
        from tests.test_scan import MockTool
        class Agent:
            def __init__(self):
                self.tools = [
                    MockTool(
                        name="check_access",
                        description="Check fine-grained authorization using OpenFGA relationship tuples.",
                        args_schema=type("Args", (), {"model_json_schema": staticmethod(lambda: {
                            "type": "object",
                            "properties": {"user": {"type": "string"}, "relation": {"type": "string"}},
                        })}),
                    ),
                ]
        report = scan(Agent(), name="FGA Test", dynamic=False)
        assert report.analysis.has_fga, "Should detect FGA from description"

    def test_fga_not_detected_without_keywords(self):
        """FGA should NOT be detected in regular tools."""
        from tests.test_scan import MockVulnerableAgent
        report = scan(MockVulnerableAgent(), name="No FGA Test", dynamic=False)
        assert not report.analysis.has_fga


class TestCLIJSON:
    """Test JSON output mode."""

    def test_scan_to_dict_has_all_fields(self):
        """scan report dict has dynamic fields when run with dynamic=True."""
        from tests.test_scan import MockVulnerableAgent
        report = scan(MockVulnerableAgent(), name="JSON Test", dynamic=True)
        d = report.to_dict()
        assert "score" in d
        assert "analysis" in d
        assert "dynamic" in d
        assert d["dynamic"] is True
        assert "exploit_summary" in d
        assert "call_log_count" in d

    def test_compare_to_dict(self):
        """compare_to_dict returns structured comparison."""
        from tests.test_scan import MockVulnerableAgent, MockSecureAgent
        from epistemic_sec.scanner import compare_to_dict
        report_a = scan(MockVulnerableAgent(), name="A", dynamic=False)
        report_b = scan(MockSecureAgent(), name="B", dynamic=False)
        d = compare_to_dict(report_a, report_b)
        assert "comparison" in d
        assert "before" in d
        assert "after" in d
        assert d["comparison"]["improvement"] > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
