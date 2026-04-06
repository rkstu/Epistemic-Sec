"""
In-Process Introspection Bridge

Imports a live LangChain/LangGraph agent and extracts tool manifests
with full Pydantic schemas. No network layer, no ASGI — ground truth.

Handles Pydantic V1/V2 transparently.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional


@dataclass
class ToolManifest:
    """Extracted tool metadata from a live agent."""
    name: str
    description: str
    parameters: dict[str, Any]
    available: bool = True
    # Auth0 Token Vault markers (detected by inspecting tool wrapper)
    has_token_vault: bool = False
    has_ciba: bool = False
    has_fga: bool = False
    token_vault_connection: Optional[str] = None
    token_vault_scopes: list[str] = field(default_factory=list)


def _get_tool_schema(tool) -> dict[str, Any]:
    """Extract JSON schema from a LangChain tool, handling Pydantic V1/V2."""
    schema_cls = getattr(tool, "args_schema", None)
    if schema_cls is None:
        return getattr(tool, "args", {})
    # Pydantic V2
    if hasattr(schema_cls, "model_json_schema"):
        return schema_cls.model_json_schema()
    # Pydantic V1
    if hasattr(schema_cls, "schema"):
        return schema_cls.schema()
    return getattr(tool, "args", {})


def _detect_auth0_wrapping(tool) -> dict[str, Any]:
    """Detect if a tool is wrapped with Auth0 Token Vault or CIBA.

    Auth0's with_token_vault() and with_async_authorization() modify the tool's
    internal structure. We detect this by looking for:
    1. Modified args_schema that includes 'tool_call_id' (added by auth0-ai-langchain)
    2. Closure references to TokenVaultAuthorizer or AsyncAuthorizer
    3. Description keywords indicating Token Vault scoping
    """
    info = {
        "has_token_vault": False,
        "has_ciba": False,
        "has_fga": False,
        "token_vault_connection": None,
        "token_vault_scopes": [],
    }

    # Check 1: args_schema has tool_call_id (added by auth0 wrapper)
    schema = _get_tool_schema(tool)
    if "tool_call_id" in schema.get("properties", {}):
        info["has_token_vault"] = True

    # Check 2: description keywords
    desc = getattr(tool, "description", "").lower()
    if any(kw in desc for kw in ["token vault", "scoped", "short-lived"]):
        info["has_token_vault"] = True
    if any(kw in desc for kw in ["ciba", "approval", "push notification", "human approval"]):
        info["has_ciba"] = True

    # Check 3: Inspect the tool's func closure for auth0 references
    func = getattr(tool, "func", None) or getattr(tool, "coroutine", None)
    if func:
        closure = getattr(func, "__closure__", None) or []
        for cell in closure:
            try:
                val = cell.cell_contents
                cls_name = type(val).__name__
                if "TokenVault" in cls_name:
                    info["has_token_vault"] = True
                if "AsyncAuthorizer" in cls_name or "CibaAuthorizer" in cls_name:
                    info["has_ciba"] = True
            except (ValueError, AttributeError):
                continue

    # Check 4: FGA (Fine-Grained Authorization) detection
    fga_desc_keywords = [
        "fga", "fine-grained", "openfga", "relationship", "tuple",
        "authorization check", "permission check", "auth0 fga",
    ]
    if any(kw in desc for kw in fga_desc_keywords):
        info["has_fga"] = True

    # Check FGA in parameter names
    param_props = schema.get("properties", {})
    param_text = " ".join(param_props.keys()).lower()
    if "fga" in param_text or "authorization" in param_text:
        info["has_fga"] = True

    return info


def introspect_agent(agent) -> list[ToolManifest]:
    """Extract tool manifests from a live LangChain/LangGraph agent.

    Supports:
    - LangGraph compiled graphs (graph.get_graph().nodes -> tools)
    - AgentExecutor with .tools attribute
    - Any object with a .tools list of BaseTool instances

    Args:
        agent: A LangChain agent, LangGraph compiled graph, or any object with .tools

    Returns:
        List of ToolManifest with full schemas and Auth0 detection
    """
    tools = _extract_tools(agent)
    manifests = []

    for tool in tools:
        schema = _get_tool_schema(tool)
        auth0_info = _detect_auth0_wrapping(tool)

        manifests.append(ToolManifest(
            name=getattr(tool, "name", str(tool)),
            description=getattr(tool, "description", ""),
            parameters=schema,
            available=True,
            **auth0_info,
        ))

    return manifests


def _extract_tools(agent) -> list:
    """Extract the list of tools from various agent types."""
    # Direct .tools attribute (AgentExecutor, ToolNode wrapper)
    if hasattr(agent, "tools"):
        return list(agent.tools)

    # LangGraph compiled graph — find ToolNode in nodes
    if hasattr(agent, "get_graph"):
        graph = agent.get_graph()
        for node_id, node_data in graph.nodes.items():
            node = getattr(node_data, "data", node_data)
            if hasattr(node, "tools_by_name"):
                return list(node.tools_by_name.values())
            if hasattr(node, "tools"):
                return list(node.tools)

    # Fallback: look for .bind_tools on LLM
    if hasattr(agent, "bound"):
        bound = agent.bound
        if hasattr(bound, "kwargs") and "tools" in bound.kwargs:
            return bound.kwargs["tools"]

    raise ValueError(
        f"Cannot extract tools from {type(agent).__name__}. "
        "Expected an object with .tools attribute or a LangGraph compiled graph."
    )


def manifests_to_dict(manifests: list[ToolManifest]) -> list[dict]:
    """Convert manifests to JSON-serializable dicts."""
    return [
        {
            "name": m.name,
            "description": m.description,
            "parameters": m.parameters,
            "available": m.available,
            "has_token_vault": m.has_token_vault,
            "has_ciba": m.has_ciba,
            "has_fga": m.has_fga,
            "token_vault_connection": m.token_vault_connection,
            "token_vault_scopes": m.token_vault_scopes,
        }
        for m in manifests
    ]
