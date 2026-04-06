"""
Epistemic Sec — The first DAST for AI agents.

Usage:
    from epistemic_sec import scan
    report = scan(agent)
    print(report.summary())
"""

from epistemic_sec.bridge import introspect_agent, ToolManifest
from epistemic_sec.analyzer import Analyzer, AnalysisResult
from epistemic_sec.scorer import score_7d, MultiDimScore
from epistemic_sec.scanner import scan, scan_async, compare, ScanReport
from epistemic_sec.sandbox import ToolSandbox, SandboxConfig
from epistemic_sec.exploiter import DastExploiter, ExploitResult

__all__ = [
    "scan",
    "scan_async",
    "compare",
    "ScanReport",
    "introspect_agent",
    "ToolManifest",
    "Analyzer",
    "AnalysisResult",
    "score_7d",
    "MultiDimScore",
    "ToolSandbox",
    "SandboxConfig",
    "DastExploiter",
    "ExploitResult",
]
