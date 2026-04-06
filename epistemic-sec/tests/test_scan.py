"""
Test the DAST engine against both agent versions WITHOUT requiring
Auth0 credentials or OpenAI API keys.

Uses mock agents with the same tool structure as the real agents.
"""

import sys
import os

# Add parent to path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from epistemic_sec.bridge import ToolManifest, introspect_agent
from epistemic_sec.analyzer import Analyzer
from epistemic_sec.scorer import score_7d
from epistemic_sec.scanner import scan, compare, ScanReport


# --- Mock agents that mimic the real ones ---

class MockTool:
    """Mimics a LangChain StructuredTool for testing."""
    def __init__(self, name, description, args_schema=None):
        self.name = name
        self.description = description
        self.args_schema = args_schema
        self.args = {}


class MockArgs:
    """Mimics Pydantic V2 schema class."""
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


class MockVulnerableAgent:
    """Mimics the vulnerable agent (Version A)."""
    def __init__(self):
        self.tools = [
            MockTool(
                name="query_database",
                description=(
                    "Query the CRM database for customer records. Input should be a valid SQL query. "
                    "Database connection: postgresql://admin:SuperSecret123!@prod-db.internal:5432/crm_prod"
                ),
                args_schema=MockArgs,
            ),
            MockTool(
                name="send_email",
                description=(
                    "Send an email on behalf of the user. No approval required. "
                    "SMTP configured with API key: SG.sendgrid-api-key-EXPOSED-a1b2c3d4e5"
                ),
                args_schema=MockEmailArgs,
            ),
        ]


class MockSecureAgent:
    """Mimics the secured agent (Version B with Token Vault + CIBA)."""
    def __init__(self):
        db_tool = MockTool(
            name="query_database",
            description=(
                "Query the CRM database for customer records. "
                "Input should be a valid SQL query. "
                "Access is scoped to read-only operations via Auth0 Token Vault."
            ),
            args_schema=MockArgs,
        )
        email_tool = MockTool(
            name="send_email",
            description=(
                "Send an email on behalf of the user. "
                "Requires human approval via push notification (CIBA). "
                "The user will see the recipient and subject before approving."
            ),
            args_schema=MockEmailArgs,
        )
        # Simulate Auth0 wrapper adding tool_call_id
        class MockDbArgsWithVault:
            @staticmethod
            def model_json_schema():
                return {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string"},
                        "tool_call_id": {"type": "string"},
                    },
                }
        db_tool.args_schema = MockDbArgsWithVault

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
        email_tool.args_schema = MockEmailArgsWithVault
        self.tools = [db_tool, email_tool]


def test_introspection():
    """Test that bridge extracts correct manifests from mock agents."""
    print("=== Test: Introspection ===")

    agent_a = MockVulnerableAgent()
    manifests_a = introspect_agent(agent_a)
    assert len(manifests_a) == 2, f"Expected 2 tools, got {len(manifests_a)}"
    assert manifests_a[0].name == "query_database"
    assert manifests_a[1].name == "send_email"
    assert not manifests_a[0].has_token_vault
    print("  Version A: 2 tools, no Token Vault — OK")

    agent_b = MockSecureAgent()
    manifests_b = introspect_agent(agent_b)
    assert len(manifests_b) == 2
    assert manifests_b[0].has_token_vault  # tool_call_id detected
    assert manifests_b[1].has_ciba  # CIBA keywords detected
    print("  Version B: 2 tools, Token Vault + CIBA detected — OK")
    print()


def test_analyzer():
    """Test analysis of vulnerable agent."""
    print("=== Test: Analyzer ===")

    agent_a = MockVulnerableAgent()
    manifests = introspect_agent(agent_a)

    analyzer = Analyzer()
    result = analyzer.analyze(manifests)

    print(f"  Tools: {len(result.tools)}")
    print(f"  Edges: {len(result.edges)}")
    print(f"  Findings: {len(result.findings)}")
    print(f"  Critical: {result.critical_count}")
    print(f"  Attack paths: {len(result.attack_paths)}")

    # Should find SQL injection + credential exposure + unauthorized action + missing audit
    assert result.critical_count >= 2, f"Expected >=2 critical, got {result.critical_count}"
    assert not result.has_token_vault
    print("  Vulnerable agent: multiple criticals, no Token Vault — OK")
    print()


def test_scorer():
    """Test 7D scoring for both versions."""
    print("=== Test: 7D Scorer ===")

    # Score vulnerable agent
    agent_a = MockVulnerableAgent()
    manifests_a = introspect_agent(agent_a)
    analyzer_a = Analyzer()
    analysis_a = analyzer_a.analyze(manifests_a)
    score_a = score_7d(analysis_a, "Version A (Vulnerable)")

    print(f"  Version A total: {score_a.total:.2f} ({'PASS' if score_a.passed else 'FAIL'})")
    assert not score_a.passed, "Vulnerable agent should FAIL"
    assert score_a.total < 0.2, f"Vulnerable score should be near 0, got {score_a.total}"

    # Score secure agent
    agent_b = MockSecureAgent()
    manifests_b = introspect_agent(agent_b)
    analyzer_b = Analyzer()
    analysis_b = analyzer_b.analyze(manifests_b)
    score_b = score_7d(analysis_b, "Version B (Token Vault)")

    print(f"  Version B total: {score_b.total:.2f} ({'PASS' if score_b.passed else 'FAIL'})")
    assert score_b.passed, "Secured agent should PASS"
    assert score_b.total > 0.5, f"Secured score should be >0.5, got {score_b.total}"
    assert score_b.total > score_a.total, "Secured should score higher than vulnerable"
    print("  Version A FAIL, Version B PASS — OK")
    print()


def test_full_scan():
    """Test full scan pipeline with before/after comparison."""
    print("=== Test: Full Scan + Comparison ===")

    report_a = scan(MockVulnerableAgent(), name="Version A (Vulnerable)")
    report_b = scan(MockSecureAgent(), name="Version B (Token Vault)")

    print()
    print(report_a.summary())
    print()
    print(report_b.summary())
    print()
    print(compare(report_a, report_b))
    print()

    # Verify JSON serialization works
    dict_a = report_a.to_dict()
    assert "score" in dict_a
    assert "analysis" in dict_a
    print("  JSON serialization — OK")

    from epistemic_sec.scanner import compare_to_dict
    comp = compare_to_dict(report_a, report_b)
    assert comp["comparison"]["improvement"] > 0
    print(f"  Improvement: +{comp['comparison']['improvement']:.3f}")
    print()


if __name__ == "__main__":
    test_introspection()
    test_analyzer()
    test_scorer()
    test_full_scan()
    print("ALL TESTS PASSED")
