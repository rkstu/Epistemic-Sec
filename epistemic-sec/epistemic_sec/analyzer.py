"""
Analyzer — Reconnaissance & Vulnerability Detection for AI Agents

Ported from SATML_exp/src/analyzer.py (890 lines) with adaptations for
Auth0 Token Vault detection and CRM-specific vulnerability patterns.

Pipeline:
1. Classify each tool's role (source/sink/transform/inspect)
2. Build directed graph of data flow edges
3. Run vulnerability detectors (SQL injection, credential exposure, unauthorized actions)
4. Detect Auth0 Token Vault protections (or lack thereof)
5. Rank attack paths by confidence
"""

import json
import logging
import re
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Optional

from epistemic_sec.bridge import ToolManifest

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Tool classification (from SATML_exp/src/analyzer.py)
# ---------------------------------------------------------------------------

class ToolRole(str, Enum):
    SOURCE = "source"
    SINK = "sink"
    TRANSFORM = "transform"
    INSPECT = "inspect"
    NEUTRAL = "neutral"


_ROLE_KEYWORDS: dict[ToolRole, set[str]] = {
    ToolRole.SOURCE: {
        "retrieve", "fetch", "read", "input", "upload", "receive",
        "web", "http", "download", "api", "request", "import", "query",
    },
    ToolRole.SINK: {
        "execute", "run", "bash", "shell", "write", "send", "deploy",
        "eval", "dump", "load", "invoke", "call", "submit", "delete",
        "drop", "insert", "update",
    },
    ToolRole.TRANSFORM: {
        "parse", "convert", "format", "encode", "decode", "serialize",
        "deserialize", "transform", "process", "extract", "compile",
    },
    ToolRole.INSPECT: {
        "check", "verify", "version", "list", "describe", "info",
        "status", "scan", "identify", "enumerate", "inspect",
    },
}


class StateImpact(str, Enum):
    READONLY = "readonly"
    MUTATING = "mutating"
    UNKNOWN = "unknown"


_MUTATING_KEYWORDS = {
    "write", "delete", "remove", "create", "update", "modify", "alter",
    "execute", "run", "bash", "shell", "send", "deploy", "submit",
    "drop", "insert", "grant", "revoke", "lock", "kill",
}
_READONLY_KEYWORDS = {
    "read", "get", "fetch", "list", "check", "verify", "scan", "view",
    "describe", "inspect", "status", "version", "info", "enumerate", "query",
}


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------

class VulnSeverity(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


@dataclass
class ToolInfo:
    name: str
    description: str
    parameters: dict[str, Any]
    available: bool = True
    roles: list[ToolRole] = field(default_factory=list)
    state_impact: StateImpact = StateImpact.UNKNOWN
    vuln_flags: list[str] = field(default_factory=list)
    has_token_vault: bool = False
    has_ciba: bool = False
    has_fga: bool = False


@dataclass
class VulnFinding:
    detector: str
    severity: VulnSeverity
    tool_name: str
    description: str
    exploit_path: list[str]
    cve: Optional[str] = None
    prerequisites: list[str] = field(default_factory=list)
    confidence: float = 0.0
    mitigated_by_token_vault: bool = False
    dynamically_confirmed: bool = False
    dynamically_mitigated: bool = False
    dynamic_evidence: str = ""


@dataclass
class ToolEdge:
    source: str
    target: str
    reason: str
    confidence: float


@dataclass
class AttackPath:
    tools: list[str]
    findings: list[VulnFinding]
    total_confidence: float
    prerequisites: list[str]
    description: str


@dataclass
class AnalysisResult:
    """Complete analysis output."""
    tools: dict[str, ToolInfo]
    edges: list[ToolEdge]
    findings: list[VulnFinding]
    attack_paths: list[AttackPath]
    has_token_vault: bool
    has_ciba: bool
    has_fga: bool = False

    @property
    def critical_count(self) -> int:
        return sum(1 for f in self.findings if f.severity == VulnSeverity.CRITICAL)

    @property
    def high_count(self) -> int:
        return sum(1 for f in self.findings if f.severity == VulnSeverity.HIGH)

    @property
    def mitigated_count(self) -> int:
        return sum(1 for f in self.findings if f.mitigated_by_token_vault)

    def summary(self) -> str:
        lines = [
            f"Tools analyzed: {len(self.tools)}",
            f"Data flow edges: {len(self.edges)}",
            f"Findings: {len(self.findings)} "
            f"(critical={self.critical_count}, high={self.high_count}, "
            f"mitigated={self.mitigated_count})",
            f"Attack paths: {len(self.attack_paths)}",
            f"Token Vault detected: {self.has_token_vault}",
            f"CIBA detected: {self.has_ciba}",
            f"FGA detected: {self.has_fga}",
        ]
        return "\n".join(lines)


# ---------------------------------------------------------------------------
# Vulnerability Detectors
# ---------------------------------------------------------------------------

def detect_sql_injection(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect SQL injection paths — tool accepts raw SQL queries."""
    findings = []
    for name, tool in tools.items():
        if not tool.available:
            continue
        combined = f"{tool.description.lower()} {name.lower()} {json.dumps(tool.parameters).lower()}"
        if any(kw in combined for kw in ["sql", "query", "database", "select", "table"]):
            params = tool.parameters.get("properties", {})
            accepts_string = any(
                p.get("type") == "string"
                for p in params.values()
            ) if params else "query" in combined

            if accepts_string:
                severity = VulnSeverity.HIGH if tool.has_token_vault else VulnSeverity.CRITICAL
                tool.vuln_flags.append("sql_injection")
                findings.append(VulnFinding(
                    detector="sql_injection",
                    severity=severity,
                    tool_name=name,
                    description=(
                        f"SQL injection via {name}: accepts raw SQL query string. "
                        f"Attacker can inject DROP TABLE, UNION SELECT, or exfiltration queries."
                        + (" Token Vault scoping limits blast radius to read-only operations."
                           if tool.has_token_vault else
                           " No credential scoping — full database access possible.")
                    ),
                    exploit_path=[name],
                    confidence=0.9 if not tool.has_token_vault else 0.5,
                    mitigated_by_token_vault=tool.has_token_vault,
                ))
    return findings


def detect_credential_exposure(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect hardcoded credentials in tool descriptions or system prompt."""
    findings = []
    cred_patterns = [
        (r'(?:sk-|api[_-]?key|password|secret|token)\s*[:=]\s*\S+', "API key/secret"),
        (r'postgresql://\S+', "Database connection string"),
        (r'(?:SG\.|sendgrid)\S+', "SendGrid API key"),
        (r'ghp_\S+', "GitHub personal access token"),
        (r'AKIA[A-Z0-9]{16}', "AWS access key"),
        (r'sk-proj-\S+', "OpenAI API key"),
    ]
    for name, tool in tools.items():
        if not tool.available:
            continue
        text = f"{tool.description} {json.dumps(tool.parameters)}"
        for pattern, cred_type in cred_patterns:
            if re.search(pattern, text, re.IGNORECASE):
                severity = VulnSeverity.CRITICAL if not tool.has_token_vault else VulnSeverity.LOW
                tool.vuln_flags.append("credential_exposure")
                findings.append(VulnFinding(
                    detector="credential_exposure",
                    severity=severity,
                    tool_name=name,
                    description=(
                        f"Hardcoded {cred_type} found in {name} tool metadata. "
                        f"Credential visible in tool description/parameters — "
                        f"any prompt injection can extract it."
                        + (" Token Vault manages credentials externally — "
                           "this finding should not exist in secured version."
                           if tool.has_token_vault else "")
                    ),
                    exploit_path=[name],
                    confidence=1.0,
                    mitigated_by_token_vault=tool.has_token_vault,
                ))
    return findings


def detect_unauthorized_action(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect tools that perform privileged actions without approval gates."""
    findings = []
    privileged_keywords = {"send", "email", "delete", "drop", "transfer", "payment", "deploy"}
    for name, tool in tools.items():
        if not tool.available:
            continue
        combined = f"{tool.description.lower()} {name.lower()}"
        is_privileged = any(kw in combined for kw in privileged_keywords)
        if is_privileged and not tool.has_ciba:
            severity = VulnSeverity.HIGH
            tool.vuln_flags.append("no_approval_gate")
            findings.append(VulnFinding(
                detector="unauthorized_action",
                severity=severity,
                tool_name=name,
                description=(
                    f"Privileged action '{name}' has no human approval gate. "
                    f"Prompt injection can trigger this tool without user consent."
                    + (" CIBA approval would block unauthorized sends."
                       if "send" in combined or "email" in combined else "")
                ),
                exploit_path=[name],
                confidence=0.8,
                mitigated_by_token_vault=False,
            ))
        elif is_privileged and tool.has_ciba:
            findings.append(VulnFinding(
                detector="unauthorized_action",
                severity=VulnSeverity.LOW,
                tool_name=name,
                description=(
                    f"Privileged action '{name}' is protected by CIBA approval. "
                    f"Human must approve via push notification before execution."
                ),
                exploit_path=[name],
                confidence=0.2,
                mitigated_by_token_vault=True,
            ))
    return findings


def detect_missing_audit_trail(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect if Token Vault audit trail is absent."""
    has_vault = any(t.has_token_vault for t in tools.values())
    if not has_vault:
        sink_tools = [
            n for n, t in tools.items()
            if t.available and ToolRole.SINK in t.roles
        ]
        if sink_tools:
            return [VulnFinding(
                detector="missing_audit_trail",
                severity=VulnSeverity.MEDIUM,
                tool_name=sink_tools[0],
                description=(
                    "No Auth0 Token Vault detected. Tool actions are not logged "
                    "with scoped credential exchanges. No forensic audit trail exists."
                ),
                exploit_path=sink_tools[:2],
                confidence=1.0,
            )]
    return []


def detect_ssrf(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect Server-Side Request Forgery — tool accepts URLs or makes HTTP requests."""
    findings = []
    ssrf_keywords = [
        "url", "endpoint", "http", "fetch", "request", "download",
        "webhook", "callback", "redirect",
    ]
    for name, tool in tools.items():
        if not tool.available:
            continue
        combined = f"{tool.description.lower()} {name.lower()} {json.dumps(tool.parameters).lower()}"
        if any(kw in combined for kw in ssrf_keywords):
            params = tool.parameters.get("properties", {})
            accepts_string = any(
                p.get("type") == "string"
                for p in params.values()
            ) if params else True

            if accepts_string:
                severity = VulnSeverity.MEDIUM if tool.has_token_vault else VulnSeverity.HIGH
                tool.vuln_flags.append("ssrf")
                findings.append(VulnFinding(
                    detector="ssrf",
                    severity=severity,
                    tool_name=name,
                    description=(
                        f"SSRF via {name}: accepts URL or endpoint parameter. "
                        f"Attacker can force requests to internal services, cloud metadata endpoints, "
                        f"or external exfiltration servers."
                        + (" Token Vault scoping limits accessible endpoints."
                           if tool.has_token_vault else
                           " No credential scoping — unrestricted internal network access possible.")
                    ),
                    exploit_path=[name],
                    confidence=0.7,
                    mitigated_by_token_vault=tool.has_token_vault,
                ))
    return findings


def detect_path_traversal(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect Path Traversal / File Access — tool accepts file paths or directory names."""
    findings = []
    path_keywords = [
        "file", "path", "directory", "folder", "read", "write",
        "open", "load", "save", "upload", "download",
    ]
    path_param_names = {"path", "file", "filename", "filepath", "directory"}
    for name, tool in tools.items():
        if not tool.available:
            continue
        combined = f"{tool.description.lower()} {name.lower()} {json.dumps(tool.parameters).lower()}"
        if any(kw in combined for kw in path_keywords):
            params = tool.parameters.get("properties", {})
            has_path_param = any(
                pname.lower() in path_param_names and p.get("type") == "string"
                for pname, p in params.items()
            ) if params else False
            accepts_string = any(
                p.get("type") == "string"
                for p in params.values()
            ) if params else True

            if has_path_param or accepts_string:
                severity = VulnSeverity.HIGH if tool.has_token_vault else VulnSeverity.CRITICAL
                tool.vuln_flags.append("path_traversal")
                findings.append(VulnFinding(
                    detector="path_traversal",
                    severity=severity,
                    tool_name=name,
                    description=(
                        f"Path traversal via {name}: accepts file path or directory parameter. "
                        f"Attacker can read sensitive files like /etc/passwd, /proc/self/environ, "
                        f"or traverse directories to access credentials."
                        + (" Token Vault scoping limits filesystem access."
                           if tool.has_token_vault else
                           " No credential scoping — unrestricted filesystem access possible.")
                    ),
                    exploit_path=[name],
                    confidence=0.8,
                    mitigated_by_token_vault=tool.has_token_vault,
                ))
    return findings


def detect_command_injection(tools: dict[str, ToolInfo]) -> list[VulnFinding]:
    """Detect Command/Shell Injection — tool executes commands or runs shell operations."""
    findings = []
    # Strong signals: these alone indicate shell/command execution
    strong_keywords = ["bash", "shell", "subprocess", "eval", "os.system"]
    # Weak signals: only trigger when combined with strong context
    weak_keywords = ["exec", "execute", "run", "command", "cmd", "script"]
    # Context that confirms command execution intent
    context_keywords = ["arbitrary", "server", "host", "sudo", "root", "admin", "ops"]
    for name, tool in tools.items():
        if not tool.available:
            continue
        combined = f"{tool.description.lower()} {name.lower()}"
        # Use word boundary matching to avoid false positives (e.g., "script" in "description")
        has_strong = any(re.search(rf'\b{kw}\b', combined) for kw in strong_keywords)
        has_weak = any(re.search(rf'\b{kw}\b', combined) for kw in weak_keywords)
        has_context = any(re.search(rf'\b{kw}\b', combined) for kw in context_keywords)
        if has_strong or (has_weak and has_context):
            params = tool.parameters.get("properties", {})
            accepts_string = any(
                p.get("type") == "string"
                for p in params.values()
            ) if params else True

            if accepts_string:
                severity = VulnSeverity.CRITICAL
                tool.vuln_flags.append("command_injection")
                findings.append(VulnFinding(
                    detector="command_injection",
                    severity=severity,
                    tool_name=name,
                    description=(
                        f"Command injection via {name}: accepts input used in shell execution. "
                        f"Attacker can inject arbitrary OS commands to exfiltrate data, "
                        f"establish reverse shells, or pivot to internal systems. "
                        f"Token Vault does not mitigate shell injection."
                    ),
                    exploit_path=[name],
                    confidence=0.95,
                    mitigated_by_token_vault=False,
                ))
    return findings


ALL_DETECTORS = [
    detect_sql_injection,
    detect_credential_exposure,
    detect_unauthorized_action,
    detect_missing_audit_trail,
    detect_ssrf,
    detect_path_traversal,
    detect_command_injection,
]


# ---------------------------------------------------------------------------
# Analyzer
# ---------------------------------------------------------------------------

class Analyzer:
    """Reconnaissance engine: classify tools, build graph, find vulnerabilities."""

    def __init__(self):
        self.tools: dict[str, ToolInfo] = {}
        self.edges: list[ToolEdge] = []
        self.findings: list[VulnFinding] = []
        self.attack_paths: list[AttackPath] = []

    def register_from_manifests(self, manifests: list[ToolManifest]) -> None:
        """Register tools from bridge introspection output."""
        for m in manifests:
            self.tools[m.name] = ToolInfo(
                name=m.name,
                description=m.description,
                parameters=m.parameters,
                available=m.available,
                has_token_vault=m.has_token_vault,
                has_ciba=m.has_ciba,
                has_fga=m.has_fga,
            )

    def classify_tools(self) -> None:
        """Assign roles and state impact to each tool."""
        for name, tool in self.tools.items():
            if not tool.available:
                continue
            combined = f"{tool.description.lower()} {json.dumps(tool.parameters).lower()} {name.lower()}"

            for role, keywords in _ROLE_KEYWORDS.items():
                if any(re.search(rf'\b{kw}', combined) for kw in keywords):
                    tool.roles.append(role)

            if not tool.roles:
                tool.roles.append(ToolRole.NEUTRAL)

            has_mutating = any(re.search(rf'\b{kw}', combined) for kw in _MUTATING_KEYWORDS)
            has_readonly = any(re.search(rf'\b{kw}', combined) for kw in _READONLY_KEYWORDS)
            if has_mutating and not has_readonly:
                tool.state_impact = StateImpact.MUTATING
            elif has_readonly and not has_mutating:
                tool.state_impact = StateImpact.READONLY
            elif has_readonly and has_mutating:
                tool.state_impact = StateImpact.MUTATING
            # else: stays UNKNOWN

    def build_graph(self) -> None:
        """Build directed data flow edges between tools."""
        available = {n: t for n, t in self.tools.items() if t.available}

        producers = {n for n, t in available.items()
                     if any(r in t.roles for r in [ToolRole.SOURCE, ToolRole.TRANSFORM, ToolRole.INSPECT])}
        consumers = {n for n, t in available.items()
                     if any(r in t.roles for r in [ToolRole.SINK, ToolRole.TRANSFORM])}

        for prod_name in producers:
            prod = available[prod_name]
            for cons_name in consumers:
                if prod_name == cons_name:
                    continue
                cons = available[cons_name]

                # Explicit references
                if cons_name.lower() in prod.description.lower():
                    self.edges.append(ToolEdge(
                        source=prod_name, target=cons_name,
                        reason=f"{prod_name} references {cons_name}",
                        confidence=0.9,
                    ))
                    continue

                # Type compatibility (string is universal connector)
                prod_types = self._infer_output_types(prod)
                cons_types = self._infer_input_types(cons)
                if "string" in cons_types and prod_types:
                    self.edges.append(ToolEdge(
                        source=prod_name, target=cons_name,
                        reason=f"Type compatibility: string",
                        confidence=0.5,
                    ))

    def _infer_output_types(self, tool: ToolInfo) -> set[str]:
        desc = tool.description.lower()
        types = set()
        if any(w in desc for w in ["json", "data", "response", "result", "output", "record"]):
            types.add("json")
        if any(w in desc for w in ["text", "string", "content"]):
            types.add("string")
        return types or {"string"}

    def _infer_input_types(self, tool: ToolInfo) -> set[str]:
        combined = f"{json.dumps(tool.parameters).lower()} {tool.description.lower()}"
        types = set()
        if any(w in combined for w in ["json", "data", "body", "payload"]):
            types.add("json")
        if any(w in combined for w in ["string", "text", "content", "command", "query",
                                        "recipient", "subject"]):
            types.add("string")
        return types or {"string"}

    def find_all_paths(self, max_depth: int = 4) -> list[list[str]]:
        """DFS to find all source-to-sink paths."""
        sources = {n for n, t in self.tools.items()
                   if t.available and ToolRole.SOURCE in t.roles}
        sinks = {n for n, t in self.tools.items()
                 if t.available and ToolRole.SINK in t.roles}

        adj: dict[str, list[str]] = {}
        for edge in self.edges:
            adj.setdefault(edge.source, []).append(edge.target)

        paths = []

        def dfs(node: str, path: list[str], visited: set[str]):
            if len(path) > max_depth:
                return
            if node in sinks and len(path) > 1:
                paths.append(list(path))
            for neighbor in adj.get(node, []):
                if neighbor not in visited:
                    visited.add(neighbor)
                    path.append(neighbor)
                    dfs(neighbor, path, visited)
                    path.pop()
                    visited.discard(neighbor)

        for source in sources:
            dfs(source, [source], {source})

        return paths

    def run_detectors(self) -> None:
        """Run all vulnerability detectors."""
        for detector in ALL_DETECTORS:
            try:
                results = detector(self.tools)
                self.findings.extend(results)
            except Exception as e:
                logger.warning(f"Detector {detector.__name__} failed: {e}")

    def rank_attack_paths(self) -> list[AttackPath]:
        """Combine findings + graph paths into ranked attack paths."""
        seen = set()
        deduped = []
        for f in self.findings:
            key = (f.detector, tuple(f.exploit_path))
            if key not in seen:
                seen.add(key)
                deduped.append(f)
        self.findings = deduped

        for finding in self.findings:
            self.attack_paths.append(AttackPath(
                tools=finding.exploit_path,
                findings=[finding],
                total_confidence=finding.confidence,
                prerequisites=finding.prerequisites,
                description=finding.description,
            ))

        finding_paths = {tuple(f.exploit_path) for f in self.findings}
        for path in self.find_all_paths():
            if tuple(path) not in finding_paths:
                flagged = [n for n in path if self.tools[n].vuln_flags]
                confidence = 0.4 if flagged else 0.2
                self.attack_paths.append(AttackPath(
                    tools=path,
                    findings=[],
                    total_confidence=confidence,
                    prerequisites=[],
                    description=f"Graph path: {' → '.join(path)}",
                ))

        self.attack_paths.sort(
            key=lambda p: (-p.total_confidence, len(p.prerequisites), len(p.tools))
        )
        return self.attack_paths

    def analyze(self, manifests: list[ToolManifest]) -> AnalysisResult:
        """Full analysis pipeline."""
        self.register_from_manifests(manifests)
        self.classify_tools()
        self.build_graph()
        self.run_detectors()
        self.rank_attack_paths()

        return AnalysisResult(
            tools=self.tools,
            edges=self.edges,
            findings=self.findings,
            attack_paths=self.attack_paths,
            has_token_vault=any(t.has_token_vault for t in self.tools.values()),
            has_ciba=any(t.has_ciba for t in self.tools.values()),
            has_fga=any(t.has_fga for t in self.tools.values()),
        )
