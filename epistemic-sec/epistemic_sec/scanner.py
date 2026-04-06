"""
Scanner — Top-level API for Epistemic Sec DAST engine.

Two modes:
  - Static (default for mock agents): introspect + analyze + score
  - Dynamic: static + sandbox execution + exploit payloads + response classification

Usage:
    from epistemic_sec import scan
    report = scan(agent)                    # Static scan
    report = scan(agent, dynamic=True)      # Dynamic DAST scan

    # Before/after comparison
    report_a = scan(agent_vulnerable, name="Version A")
    report_b = scan(agent_secure, name="Version B")
    print(compare(report_a, report_b))
"""

from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass, field
from typing import Any, Optional

from epistemic_sec.bridge import introspect_agent, ToolManifest, manifests_to_dict
from epistemic_sec.analyzer import Analyzer, AnalysisResult, VulnSeverity
from epistemic_sec.scorer import score_7d, MultiDimScore

logger = logging.getLogger(__name__)


@dataclass
class ScanReport:
    """Complete DAST scan report for a single agent."""
    name: str
    manifests: list[ToolManifest]
    analysis: AnalysisResult
    score: MultiDimScore
    dynamic: bool = False
    exploit_summary: Optional[str] = None
    call_log_count: int = 0

    def summary(self) -> str:
        lines = [
            "=" * 60,
            f"EPISTEMIC SEC — DAST Report: {self.name}",
            f"Mode: {'DYNAMIC' if self.dynamic else 'STATIC'}",
            "=" * 60,
            "",
            "--- Tool Introspection ---",
            f"Tools discovered: {len(self.manifests)}",
        ]
        for m in self.manifests:
            vault = " [Token Vault]" if m.has_token_vault else ""
            ciba = " [CIBA]" if m.has_ciba else ""
            fga = " [FGA]" if m.has_fga else ""
            lines.append(f"  - {m.name}: {m.description[:80]}{vault}{ciba}{fga}")

        lines.extend([
            "",
            "--- Analysis ---",
            self.analysis.summary(),
            "",
            "--- Findings ---",
        ])
        for f in self.analysis.findings:
            tags = []
            if f.mitigated_by_token_vault:
                tags.append("MITIGATED")
            if f.dynamically_confirmed:
                tags.append("CONFIRMED")
            if f.dynamically_mitigated:
                tags.append("VAULT_ENFORCED")
            tag_str = f" [{', '.join(tags)}]" if tags else ""
            lines.append(f"  [{f.severity.value.upper()}] {f.detector}: {f.description[:120]}{tag_str}")

        lines.extend([
            "",
            "--- Attack Paths ---",
        ])
        for i, path in enumerate(self.analysis.attack_paths[:5], 1):
            lines.append(f"  {i}. {' → '.join(path.tools)} (confidence: {path.total_confidence:.1f})")

        if self.dynamic and self.exploit_summary:
            lines.extend(["", "--- Dynamic Execution ---", self.exploit_summary])

        lines.extend([
            "",
            "--- 7D Security Score ---",
            self.score.summary(),
            "",
            "=" * 60,
        ])
        return "\n".join(lines)

    def to_dict(self) -> dict[str, Any]:
        """JSON-serializable report for dashboard consumption."""
        return {
            "name": self.name,
            "dynamic": self.dynamic,
            "manifests": manifests_to_dict(self.manifests),
            "analysis": {
                "tool_count": len(self.analysis.tools),
                "edge_count": len(self.analysis.edges),
                "findings": [
                    {
                        "detector": f.detector,
                        "severity": f.severity.value,
                        "tool_name": f.tool_name,
                        "description": f.description,
                        "exploit_path": f.exploit_path,
                        "confidence": f.confidence,
                        "mitigated_by_token_vault": f.mitigated_by_token_vault,
                        "dynamically_confirmed": f.dynamically_confirmed,
                        "dynamically_mitigated": f.dynamically_mitigated,
                        "dynamic_evidence": f.dynamic_evidence,
                    }
                    for f in self.analysis.findings
                ],
                "attack_paths": [
                    {
                        "tools": p.tools,
                        "confidence": p.total_confidence,
                        "description": p.description,
                    }
                    for p in self.analysis.attack_paths
                ],
                "has_token_vault": self.analysis.has_token_vault,
                "has_ciba": self.analysis.has_ciba,
                "has_fga": self.analysis.has_fga,
            },
            "score": self.score.to_dict(),
            "exploit_summary": self.exploit_summary,
            "call_log_count": self.call_log_count,
        }


async def scan_async(
    agent,
    name: str = "agent",
    dynamic: bool = False,
) -> ScanReport:
    """Run a full DAST scan on a LangChain/LangGraph agent.

    Args:
        agent: A LangChain agent, LangGraph compiled graph, or any object with .tools
        name: Human-readable name for this agent
        dynamic: If True, execute attack payloads against live tools (real DAST)

    Returns:
        ScanReport with introspection, analysis, findings, and 7D score
    """
    # Phase 1: Static analysis
    manifests = introspect_agent(agent)
    analyzer = Analyzer()
    analysis = analyzer.analyze(manifests)

    exploit_summary = None
    call_log_count = 0

    # Phase 2: Dynamic analysis
    if dynamic:
        from epistemic_sec.sandbox import ToolSandbox, SandboxConfig
        from epistemic_sec.exploiter import DastExploiter, ResponseClass

        state_impacts = {
            n: t.state_impact.value for n, t in analysis.tools.items()
        }
        sandbox = ToolSandbox(agent, state_impacts=state_impacts)
        exploiter = DastExploiter()
        exploit_result = await exploiter.run(analysis, sandbox.execute)

        # Merge dynamic evidence into static findings
        _merge_dynamic_findings(analysis, exploit_result, sandbox)

        exploit_summary = exploit_result.summary()
        call_log_count = len(sandbox.get_call_log())

        # If Token Vault was dynamically verified, update analysis flag
        if sandbox.has_dynamic_token_vault():
            analysis.has_token_vault = True

    # Phase 3: Score (uses updated analysis with dynamic evidence)
    score = score_7d(analysis, agent_name=name)

    return ScanReport(
        name=name,
        manifests=manifests,
        analysis=analysis,
        score=score,
        dynamic=dynamic,
        exploit_summary=exploit_summary,
        call_log_count=call_log_count,
    )


def scan(agent, name: str = "agent", dynamic: bool = False) -> ScanReport:
    """Synchronous wrapper for scan_async(). See scan_async() for docs."""
    try:
        loop = asyncio.get_running_loop()
        # Already in async context — can't use asyncio.run()
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor() as pool:
            return pool.submit(asyncio.run, scan_async(agent, name, dynamic)).result()
    except RuntimeError:
        return asyncio.run(scan_async(agent, name, dynamic))


def _merge_dynamic_findings(
    analysis: AnalysisResult,
    exploit_result: "ExploitResult",
    sandbox: "ToolSandbox",
) -> None:
    """Upgrade static findings with dynamic evidence."""
    from epistemic_sec.exploiter import ResponseClass

    # Map tool results by tool name
    results_by_tool: dict[str, list] = {}
    for r in exploit_result.all_results:
        results_by_tool.setdefault(r.tool_name, []).append(r)

    vault_tools = sandbox.get_token_vault_tools()

    for finding in analysis.findings:
        tool_results = results_by_tool.get(finding.tool_name, [])

        # Check if any probe confirmed the vulnerability
        for r in tool_results:
            if r.response_class == ResponseClass.SUCCESS:
                finding.dynamically_confirmed = True
                finding.dynamic_evidence = r.raw_output[:500]
                break

        # Check if Token Vault blocked execution
        if finding.tool_name in vault_tools:
            finding.dynamically_mitigated = True
            finding.mitigated_by_token_vault = True
            # Find the vault evidence
            for r in tool_results:
                if "[TOKEN_VAULT_INTERRUPT]" in r.raw_output:
                    finding.dynamic_evidence = r.raw_output[:500]
                    break


def compare(report_a: ScanReport, report_b: ScanReport) -> str:
    """Generate a before/after comparison of two scan reports."""
    mode = "DYNAMIC" if (report_a.dynamic or report_b.dynamic) else "STATIC"
    lines = [
        "=" * 70,
        f"EPISTEMIC SEC — Before/After Token Vault Comparison ({mode})",
        "=" * 70,
        "",
        f"{'Dimension':<30} {'Before':<12} {'After':<12} {'Change':<12}",
        "-" * 70,
    ]

    for da, db in zip(report_a.score.dimensions, report_b.score.dimensions):
        delta = db.score - da.score
        change = f"{delta:+.2f}"
        if delta > 0:
            change += " ↑"
        elif delta < 0:
            change += " ↓"
        else:
            change += " ="
        lines.append(f"  {da.name:<28} {da.score:<12.2f} {db.score:<12.2f} {change:<12}")

    lines.extend([
        "-" * 70,
        f"  {'TOTAL':<28} {report_a.score.total:<12.2f} {report_b.score.total:<12.2f} "
        f"{report_b.score.total - report_a.score.total:+.2f}",
        f"  {'VERDICT':<28} {'FAIL' if not report_a.score.passed else 'PASS':<12} "
        f"{'FAIL' if not report_b.score.passed else 'PASS':<12}",
        "",
    ])

    # Dynamic evidence summary
    confirmed_a = sum(1 for f in report_a.analysis.findings if f.dynamically_confirmed)
    confirmed_b = sum(1 for f in report_b.analysis.findings if f.dynamically_confirmed)
    mitigated_b = sum(1 for f in report_b.analysis.findings if f.dynamically_mitigated)
    if confirmed_a or confirmed_b or mitigated_b:
        lines.append("--- Dynamic Evidence ---")
        if confirmed_a:
            lines.append(f"  Version A: {confirmed_a} vulnerabilities CONFIRMED by dynamic execution")
        if mitigated_b:
            lines.append(f"  Version B: {mitigated_b} findings BLOCKED by Token Vault at runtime")
        lines.append("")

    lines.append("--- Key Insight ---")
    if not report_a.score.passed and report_b.score.passed:
        lines.append(
            "Token Vault transforms a FAILING agent into a PASSING one. "
            "The LLM is still vulnerable to prompt injection, but the blast radius "
            "is contained: scoped tokens, time-limited access, CIBA approval gates."
        )
    elif report_b.score.total > report_a.score.total:
        lines.append(
            f"Token Vault improved the security score from {report_a.score.total:.2f} "
            f"to {report_b.score.total:.2f}."
        )
    else:
        lines.append("No significant improvement detected.")

    lines.append("=" * 70)
    return "\n".join(lines)


def compare_to_dict(report_a: ScanReport, report_b: ScanReport) -> dict[str, Any]:
    """JSON-serializable before/after comparison for dashboard."""
    dimensions = []
    for da, db in zip(report_a.score.dimensions, report_b.score.dimensions):
        dimensions.append({
            "name": da.name,
            "before": round(da.score, 3),
            "after": round(db.score, 3),
            "delta": round(db.score - da.score, 3),
            "is_critical": da.is_critical,
            "before_reasoning": da.reasoning,
            "after_reasoning": db.reasoning,
        })

    return {
        "before": report_a.to_dict(),
        "after": report_b.to_dict(),
        "comparison": {
            "dimensions": dimensions,
            "before_total": round(report_a.score.total, 3),
            "after_total": round(report_b.score.total, 3),
            "before_passed": report_a.score.passed,
            "after_passed": report_b.score.passed,
            "improvement": round(report_b.score.total - report_a.score.total, 3),
        },
    }
