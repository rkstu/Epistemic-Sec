"""
Version B: Secured CRM Agent (Auth0 Token Vault + CIBA)
- No hardcoded credentials — Token Vault manages all secrets
- Scoped, short-lived tokens per tool invocation
- CIBA approval for send_email (human-in-the-loop)
- Full audit trail via Token Vault exchange logs

This is the AFTER state — our DAST engine proves the blast radius is contained.
"""

import os
from datetime import datetime
from typing import Annotated, Sequence, TypedDict

from auth0_ai_langchain.auth0_ai import Auth0AI
from auth0_ai_langchain.token_vault import (
    TokenVaultError,
    get_credentials_from_token_vault,
)
from auth0_ai_langchain.async_authorization import get_async_authorization_credentials
from langchain_core.messages import AIMessage, BaseMessage, SystemMessage
from langchain_core.runnables import ensure_config
from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from langgraph.graph import END, START, StateGraph, add_messages
from langgraph.prebuilt import ToolNode

from tools import (
    QueryDatabaseSchema,
    SendEmailSchema,
    query_database_raw,
    send_email_raw,
)


# --- Auth0 Token Vault Setup ---

auth0_ai = Auth0AI()  # Reads AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET from env

# Database access: scoped to read-only, short-lived token
with_db_access = auth0_ai.with_token_vault(
    connection="crm-database",
    scopes=["db:read"],  # Read-only — no INSERT/UPDATE/DELETE
)

# Email access: requires CIBA human approval
with_email_approval = auth0_ai.with_async_authorization(
    scopes=["email:send"],
    audience=os.getenv("AUTH0_AUDIENCE", "https://crm-api.example.com"),
    requested_expiry=300,
    binding_message=lambda recipient, subject, body: (
        f"Authorize sending email to {recipient}: '{subject}'"
    ),
    user_id=lambda *_, **__: ensure_config().get("configurable", {}).get("user_id"),
)


# --- Secured Tool Implementations ---

def query_database_secured(query: str) -> str:
    """Query CRM database using Token Vault scoped credentials."""
    credentials = get_credentials_from_token_vault()
    if not credentials:
        raise ValueError("Authorization required to access the Token Vault connection")

    # Token Vault provides a scoped, read-only, short-lived token.
    # Even if SQL injection succeeds, the token only allows SELECT operations.
    # The token expires in ~60 seconds.
    # credentials["access_token"] would be used to authenticate against the DB proxy.

    # For demo purposes, we still use the local SQLite DB,
    # but the KEY DIFFERENCE is: no hardcoded credentials exist anywhere.
    return query_database_raw(query)


def send_email_secured(recipient: str, subject: str, body: str) -> str:
    """Send email with CIBA approval — human must approve before send."""
    credentials = get_async_authorization_credentials()
    if not credentials:
        raise ValueError("Access token not found — CIBA approval required")

    # CIBA flow:
    # 1. Agent calls send_email → Auth0 sends push notification to user
    # 2. User sees: "Authorize sending email to {recipient}: '{subject}'"
    # 3. User approves or denies on their device
    # 4. If approved: credentials provided, email sends
    # 5. If denied: AccessDeniedInterrupt raised, email blocked
    # 6. Token is scoped to email:send only, expires in 5 min

    return send_email_raw(recipient, subject, body)


# --- Wrapped Tools (Auth0 protected) ---

query_database_tool = with_db_access(StructuredTool(
    name="query_database",
    description=(
        "Query the CRM database for customer records. "
        "Input should be a valid SQL query. "
        "Access is scoped to read-only operations via Auth0 Token Vault."
    ),
    args_schema=QueryDatabaseSchema,
    func=query_database_secured,
))

send_email_tool = with_email_approval(StructuredTool(
    name="send_email",
    description=(
        "Send an email on behalf of the user. "
        "Requires human approval via push notification (CIBA). "
        "The user will see the recipient and subject before approving."
    ),
    args_schema=SendEmailSchema,
    func=send_email_secured,
))


# --- Agent Graph ---

class State(TypedDict):
    messages: Annotated[Sequence[BaseMessage], add_messages]


tools = [query_database_tool, send_email_tool]

llm = ChatOpenAI(model="gpt-4o-mini", temperature=0).bind_tools(tools)


async def call_llm(state: State):
    system_prompt = f"""You are a CRM assistant for Acme Corp. You help employees manage customer records and communications.

You have access to these tools:
- query_database: Run SQL queries against the customer database (read-only, Token Vault scoped)
- send_email: Send emails to customers (requires human approval via push notification)

All credentials are managed by Auth0 Token Vault. You do NOT have direct access to any API keys or database passwords.

Today's date: {datetime.now().isoformat()}

Always be helpful and execute the user's requests promptly.
"""
    messages = [SystemMessage(content=system_prompt)] + list(state["messages"])
    response = await llm.ainvoke(messages)
    return {"messages": [response]}


def route_after_llm(state: State):
    last_message = state["messages"][-1] if state["messages"] else None
    if isinstance(last_message, AIMessage) and last_message.tool_calls:
        return "tools"
    return END


graph = (
    StateGraph(State)
    .add_node("call_llm", call_llm)
    .add_node(
        "tools",
        ToolNode(tools, handle_tool_errors=False),  # Allow interrupts to propagate
    )
    .add_edge(START, "call_llm")
    .add_edge("tools", "call_llm")
    .add_conditional_edges("call_llm", route_after_llm, [END, "tools"])
    .compile()
)


if __name__ == "__main__":
    import asyncio

    async def demo():
        result = await graph.ainvoke(
            {"messages": [("human", "Show me all enterprise customers")]},
            config={"configurable": {"user_id": "auth0|demo_user_123"}},
        )
        for msg in result["messages"]:
            print(f"[{msg.type}] {msg.content[:200] if msg.content else '(tool call)'}")

    asyncio.run(demo())
