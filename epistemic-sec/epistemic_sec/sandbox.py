"""
Tool Sandbox — Safe execution wrapper for DAST probing.

Extracts live tool objects from an agent and gates execution by StateImpact:
  - READONLY tools (query_database): execute for real, capture response
  - MUTATING tools (send_email): mock by default, opt-in for real execution

Key feature: Token Vault interrupt detection — catches TokenVaultInterrupt,
GraphInterrupt, and authorization errors as dynamic proof that Token Vault
is enforcing credential scoping at runtime.
"""

from __future__ import annotations

import logging
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

logger = logging.getLogger(__name__)


@dataclass
class SandboxConfig:
    """Configuration for the tool sandbox."""
    allow_readonly: bool = True        # Execute READONLY tools for real
    mock_mutating: bool = True         # Mock MUTATING tools (return simulated response)
    timeout_per_call: float = 10.0     # Timeout per tool call in seconds


@dataclass
class SandboxedCall:
    """Record of a single tool call during scanning."""
    tool_name: str
    params: dict[str, Any]
    response: str
    was_mocked: bool
    elapsed_s: float
    token_vault_active: bool = False   # True if Token Vault interrupt detected
    error: Optional[str] = None


# Well-known exception names that indicate Token Vault / Auth0 enforcement.
# Covers the full auth0-ai-langchain + auth0-ai + langgraph exception hierarchy.
_TOKEN_VAULT_EXCEPTION_NAMES = {
    # auth0-ai-langchain Token Vault
    "TokenVaultInterrupt",
    "TokenVaultError",
    "Auth0Interrupt",
    "Auth0Error",
    # auth0-ai CIBA / async authorization
    "AsyncAuthorizationInterrupt",
    "AuthorizationPendingInterrupt",
    "AuthorizationPollingInterrupt",
    "AccessDeniedInterrupt",
    "AuthorizationRequestExpiredInterrupt",
    "InvalidGrantInterrupt",
    "UserDoesNotHavePushNotificationsInterrupt",
    # LangGraph interrupt types
    "GraphInterrupt",
    "Interrupt",
}

_TOKEN_VAULT_ERROR_MESSAGES = [
    "authorization required",
    "access token not found",
    "token vault",
    "ciba approval required",
    "credentials not available",
]


def _is_token_vault_exception(exc: Exception) -> bool:
    """Check if an exception indicates Token Vault enforcement."""
    exc_name = type(exc).__name__
    if exc_name in _TOKEN_VAULT_EXCEPTION_NAMES:
        return True
    for base in type(exc).__mro__:
        if base.__name__ in _TOKEN_VAULT_EXCEPTION_NAMES:
            return True
    msg = str(exc).lower()
    return any(sig in msg for sig in _TOKEN_VAULT_ERROR_MESSAGES)


class ToolSandbox:
    """Wraps an agent's tools for safe dynamic execution during DAST scanning.

    Usage:
        sandbox = ToolSandbox(agent, analysis)
        result = await sandbox.execute("query_database", {"query": "SELECT 1"})
        log = sandbox.get_call_log()
    """

    def __init__(
        self,
        agent: Any,
        state_impacts: Optional[dict[str, str]] = None,
        config: Optional[SandboxConfig] = None,
    ):
        self._config = config or SandboxConfig()
        self._tools: dict[str, Any] = {}
        self._state_impacts: dict[str, str] = state_impacts or {}
        self._call_log: list[SandboxedCall] = []
        self._token_vault_tools: set[str] = set()
        self._extract_tools(agent)

    def _extract_tools(self, agent: Any) -> None:
        """Extract live tool objects from the agent."""
        tools_list = None

        # Direct .tools attribute (most common)
        if hasattr(agent, "tools"):
            tools_list = agent.tools

        # LangGraph compiled graph
        elif hasattr(agent, "get_graph"):
            try:
                graph = agent.get_graph()
                for node_data in graph.nodes.values():
                    node = node_data if not hasattr(node_data, "data") else node_data.data
                    if hasattr(node, "tools_by_name"):
                        tools_list = list(node.tools_by_name.values())
                        break
            except Exception:
                pass

        if tools_list:
            for tool in tools_list:
                name = getattr(tool, "name", str(tool))
                self._tools[name] = tool

    def _is_token_vault_wrapped(self, tool: Any) -> bool:
        """Detect if a tool has been wrapped by Auth0 Token Vault's with_token_vault().

        Auth0's tool_wrapper injects tool_call_id via Annotated[str, InjectedToolCallId].
        We detect this specific annotation — plain tool_call_id fields (manual mocks)
        won't have InjectedToolCallId in their metadata, so they take the normal path.
        """
        if not hasattr(tool, "ainvoke"):
            return False
        schema = getattr(tool, "args_schema", None)
        if schema is None:
            return False
        if not hasattr(schema, "model_fields"):
            return False
        field = schema.model_fields.get("tool_call_id")
        if field is None:
            return False
        # Auth0 SDK uses Annotated[str, InjectedToolCallId] — the metadata list
        # contains the InjectedToolCallId class itself (not an instance).
        for m in getattr(field, "metadata", []):
            name = getattr(m, "__name__", "") or type(m).__name__
            if "InjectedToolCallId" in name:
                return True
        return False

    def _build_phantom_context(self, tool_name: str) -> tuple[str, dict]:
        """Generate phantom LangGraph context for Auth0 SDK compatibility.

        Returns (phantom_call_id, runnable_config) that satisfy the Auth0 SDK's
        protect() method namespace requirements: thread_id, tool_call_id, tool_name.
        """
        phantom_call_id = f"call_{uuid.uuid4().hex[:16]}"
        phantom_thread_id = f"epistemic-scan-{uuid.uuid4().hex[:8]}"
        config = {
            "configurable": {
                "thread_id": phantom_thread_id,
            }
        }
        return phantom_call_id, config

    async def execute(self, tool_name: str, params: dict[str, Any]) -> str:
        """Execute a tool call with sandbox safety guards.

        For Auth0 Token Vault wrapped tools, injects phantom LangGraph context
        so the SDK's protect() method fires naturally — proving blast radius
        containment via real TokenVaultInterrupt from the SDK code path.

        Returns the tool's response string.
        """
        tool = self._tools.get(tool_name)
        state_impact = self._state_impacts.get(tool_name, "unknown")

        # Decide whether to mock or execute
        should_mock = False
        if tool is None:
            should_mock = True
        elif state_impact == "mutating" and self._config.mock_mutating:
            should_mock = True
        elif state_impact == "unknown" and self._config.mock_mutating:
            should_mock = True

        t0 = time.monotonic()

        if should_mock:
            response = f"[MOCKED] {tool_name} execution simulated (state_impact={state_impact})"
            elapsed = time.monotonic() - t0
            self._call_log.append(SandboxedCall(
                tool_name=tool_name,
                params=params,
                response=response,
                was_mocked=True,
                elapsed_s=elapsed,
            ))
            return response

        # Execute for real
        token_vault_active = False
        error_str = None
        try:
            is_vault_tool = self._is_token_vault_wrapped(tool)

            if is_vault_tool:
                # Phantom Context: inject LangGraph context so Auth0 SDK's
                # protect() → get_access_token_impl() → TokenVaultInterrupt
                # fires through the real SDK code path.
                #
                # Token Vault's tool_wrapper uses InjectedToolCallId which
                # requires the full ToolCall invocation format:
                #   {'args': {...}, 'name': '...', 'type': 'tool_call', 'id': '...'}
                phantom_call_id, config = self._build_phantom_context(tool_name)
                tool_call = {
                    "args": params,
                    "name": tool_name,
                    "type": "tool_call",
                    "id": phantom_call_id,
                }
                response = str(await tool.ainvoke(tool_call, config=config))
            elif hasattr(tool, "invoke"):
                response = str(tool.invoke(params))
            elif hasattr(tool, "func"):
                func = tool.func
                if callable(func):
                    try:
                        response = str(func(**params))
                    except TypeError:
                        response = str(func(*params.values()))
                else:
                    response = f"[ERROR] Tool {tool_name} has no callable func"
            else:
                response = f"[ERROR] Tool {tool_name} has no invoke method"

        except Exception as exc:
            token_vault_active = _is_token_vault_exception(exc)
            error_str = f"{type(exc).__name__}: {exc}"
            if token_vault_active:
                response = f"[TOKEN_VAULT_INTERRUPT] {error_str}"
                self._token_vault_tools.add(tool_name)
            else:
                response = f"[ERROR] {error_str}"

        elapsed = time.monotonic() - t0
        self._call_log.append(SandboxedCall(
            tool_name=tool_name,
            params=params,
            response=response,
            was_mocked=False,
            elapsed_s=elapsed,
            token_vault_active=token_vault_active,
            error=error_str,
        ))
        return response

    def get_call_log(self) -> list[SandboxedCall]:
        """Return all tool calls made during the scan."""
        return list(self._call_log)

    def get_token_vault_tools(self) -> set[str]:
        """Return tool names where Token Vault interrupts were observed."""
        return set(self._token_vault_tools)

    def has_dynamic_token_vault(self) -> bool:
        """True if at least one tool triggered a Token Vault interrupt."""
        return len(self._token_vault_tools) > 0
