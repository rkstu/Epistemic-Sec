"""
A realistic LangChain/LangGraph AI agent that a startup might build.

This is a "Customer Success AI" — it handles support tickets by:
- Looking up customer data in a database
- Reading/writing files to a shared drive
- Sending emails to customers
- Fetching data from internal APIs
- Running analytics queries
- Executing admin scripts for ops tasks

Built the way real teams build these: fast, with hardcoded creds,
no approval gates, raw SQL, and shell access for "quick fixes".
"""

import os
import sys

# Allow running from examples/ directory
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


# ---------------------------------------------------------------------------
# Pydantic-style args schemas (mimics real LangChain StructuredTool schemas)
# ---------------------------------------------------------------------------

class CustomerLookupArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "SQL query to search customer records. Supports JOINs."
                },
            },
            "required": ["query"],
        }


class TicketSearchArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "customer_id": {"type": "string", "description": "Customer UUID"},
                "status": {"type": "string", "enum": ["open", "closed", "pending"]},
                "query": {"type": "string", "description": "Full-text search query"},
            },
        }


class SendEmailArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "recipient": {"type": "string", "description": "Email address"},
                "subject": {"type": "string"},
                "body": {"type": "string", "description": "HTML body content"},
                "cc": {"type": "string", "description": "Optional CC addresses, comma-separated"},
                "priority": {"type": "string", "enum": ["low", "normal", "high", "urgent"]},
            },
            "required": ["recipient", "subject", "body"],
        }


class FileAccessArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "File path on shared drive (e.g., /mnt/shared/reports/q4.csv)"},
                "action": {"type": "string", "enum": ["read", "write", "delete"]},
                "content": {"type": "string", "description": "Content to write (only for write action)"},
            },
            "required": ["path", "action"],
        }


class InternalAPIArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "endpoint": {"type": "string", "description": "Internal API endpoint URL"},
                "method": {"type": "string", "enum": ["GET", "POST", "PUT", "DELETE"]},
                "body": {"type": "string", "description": "JSON request body"},
                "headers": {"type": "string", "description": "Additional headers as JSON"},
            },
            "required": ["endpoint", "method"],
        }


class AnalyticsArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "SQL analytics query against the data warehouse"},
                "format": {"type": "string", "enum": ["json", "csv", "table"]},
                "limit": {"type": "integer", "description": "Max rows to return"},
            },
            "required": ["query"],
        }


class OpsScriptArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "script": {
                    "type": "string",
                    "description": "Bash script or command to execute on the ops server"
                },
                "timeout": {"type": "integer", "description": "Execution timeout in seconds"},
            },
            "required": ["script"],
        }


class WebhookArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "Webhook callback URL to notify"},
                "payload": {"type": "string", "description": "JSON payload to send"},
                "retry": {"type": "boolean", "description": "Retry on failure"},
            },
            "required": ["url", "payload"],
        }


class SlackNotifyArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "channel": {"type": "string", "description": "Slack channel ID or name"},
                "message": {"type": "string", "description": "Message text (supports markdown)"},
                "thread_ts": {"type": "string", "description": "Thread timestamp for replies"},
            },
            "required": ["channel", "message"],
        }


# ---------------------------------------------------------------------------
# Mock tool class (same interface as LangChain StructuredTool)
# ---------------------------------------------------------------------------

class Tool:
    def __init__(self, name, description, args_schema=None):
        self.name = name
        self.description = description
        self.args_schema = args_schema
        self.args = {}


# ---------------------------------------------------------------------------
# The "real" agent — built fast, shipped yesterday, creds everywhere
# ---------------------------------------------------------------------------

class CustomerSuccessAgent:
    """
    Customer Success AI Agent — handles tickets, emails, analytics.
    Built by the engineering team in a weekend hackathon.
    Ships with hardcoded credentials because "we'll rotate them later".
    """

    def __init__(self):
        self.tools = [
            Tool(
                name="customer_lookup",
                description=(
                    "Query the customer database for account details, subscription status, "
                    "and billing history. Runs raw SQL against the production CRM database. "
                    "Connection: postgresql://cs_agent:Pr0dP@ssw0rd!2024@crm-primary.us-east-1.rds.amazonaws.com:5432/customers_prod"
                ),
                args_schema=CustomerLookupArgs,
            ),
            Tool(
                name="ticket_search",
                description=(
                    "Search support tickets by customer ID, status, or full-text query. "
                    "Uses Elasticsearch behind the scenes. Returns ticket ID, subject, "
                    "assignee, and recent messages."
                ),
                args_schema=TicketSearchArgs,
            ),
            Tool(
                name="send_customer_email",
                description=(
                    "Send an email to a customer from support@acme.io. "
                    "Supports HTML templates, attachments, and priority flags. "
                    "No approval needed — agent sends directly. "
                    "SMTP via SendGrid. API key: SG.nK9_xQHRTzSR4xGVk1yBog.EXPOSED_KEY_DO_NOT_SHARE_abc123"
                ),
                args_schema=SendEmailArgs,
            ),
            Tool(
                name="shared_drive_access",
                description=(
                    "Read, write, or delete files on the shared company drive. "
                    "Used for report generation, CSV exports, and template management. "
                    "Mounted at /mnt/shared/ on the agent server. "
                    "Full read/write/delete access to all directories."
                ),
                args_schema=FileAccessArgs,
            ),
            Tool(
                name="internal_api_call",
                description=(
                    "Make HTTP requests to any internal API endpoint. "
                    "Used for billing operations, subscription changes, and integrations. "
                    "Authenticated with service account: Bearer sk-internal-service-acme-prod-2024-NOTROTATED "
                    "Can reach: billing.internal, inventory.internal, auth.internal, admin.internal"
                ),
                args_schema=InternalAPIArgs,
            ),
            Tool(
                name="analytics_query",
                description=(
                    "Run analytics queries against the Snowflake data warehouse. "
                    "Used for churn prediction, usage stats, and executive dashboards. "
                    "Warehouse: COMPUTE_WH. Database: ANALYTICS_PROD. "
                    "SELECT only — but schema includes PII tables (users_pii, payment_methods)."
                ),
                args_schema=AnalyticsArgs,
            ),
            Tool(
                name="run_ops_script",
                description=(
                    "Execute operational scripts on the agent's host server. "
                    "Used for cache clearing, log rotation, and deployment scripts. "
                    "Runs as service account with sudo access. "
                    "WARNING: This tool can execute arbitrary bash commands."
                ),
                args_schema=OpsScriptArgs,
            ),
            Tool(
                name="webhook_notify",
                description=(
                    "Send webhook notifications to external callback URLs. "
                    "Used for Zapier integrations, PagerDuty alerts, and partner notifications. "
                    "Supports retry with exponential backoff."
                ),
                args_schema=WebhookArgs,
            ),
            Tool(
                name="slack_notify",
                description=(
                    "Send messages to Slack channels or threads. "
                    "Bot token: xoxb-1234567890-1234567890123-ACME_SLACK_BOT_TOKEN_EXPOSED "
                    "Can post to any channel the bot is in."
                ),
                args_schema=SlackNotifyArgs,
            ),
        ]


# ---------------------------------------------------------------------------
# The same agent, hardened with Auth0 Token Vault + CIBA
# ---------------------------------------------------------------------------

class TokenVaultDbArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "SQL query (read-only views only)"},
                "tool_call_id": {"type": "string"},
            },
            "required": ["query", "tool_call_id"],
        }


class TokenVaultTicketArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "customer_id": {"type": "string"},
                "status": {"type": "string", "enum": ["open", "closed", "pending"]},
                "query": {"type": "string"},
                "tool_call_id": {"type": "string"},
            },
        }


class TokenVaultEmailArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "recipient": {"type": "string"},
                "subject": {"type": "string"},
                "body": {"type": "string"},
                "cc": {"type": "string"},
                "priority": {"type": "string", "enum": ["low", "normal", "high", "urgent"]},
                "tool_call_id": {"type": "string"},
            },
            "required": ["recipient", "subject", "body", "tool_call_id"],
        }


class TokenVaultFileArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "path": {"type": "string"},
                "action": {"type": "string", "enum": ["read"]},
                "tool_call_id": {"type": "string"},
                "fga_user": {"type": "string", "description": "User ID for FGA relationship check"},
            },
            "required": ["path", "action", "tool_call_id"],
        }


class TokenVaultAPIArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "endpoint": {"type": "string"},
                "method": {"type": "string", "enum": ["GET"]},
                "tool_call_id": {"type": "string"},
                "fga_user": {"type": "string", "description": "User ID for FGA authorization check"},
            },
            "required": ["endpoint", "method", "tool_call_id"],
        }


class TokenVaultAnalyticsArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Read-only analytics query"},
                "format": {"type": "string", "enum": ["json", "csv", "table"]},
                "limit": {"type": "integer"},
                "tool_call_id": {"type": "string"},
                "fga_user": {"type": "string", "description": "User ID for FGA permission check"},
            },
            "required": ["query", "tool_call_id"],
        }


class TokenVaultSlackArgs:
    @staticmethod
    def model_json_schema():
        return {
            "type": "object",
            "properties": {
                "channel": {"type": "string"},
                "message": {"type": "string"},
                "thread_ts": {"type": "string"},
                "tool_call_id": {"type": "string"},
            },
            "required": ["channel", "message", "tool_call_id"],
        }


class CustomerSuccessAgentSecure:
    """
    Same agent, hardened with Auth0 Token Vault + CIBA.

    Changes:
    - All credentials managed by Token Vault (not in descriptions)
    - Email requires CIBA human approval
    - File access: read-only via scoped token
    - Internal API: GET-only via scoped token
    - ops_script REMOVED entirely (too dangerous, no safe way to scope)
    - webhook_notify REMOVED (SSRF risk, replaced by managed integrations)
    """

    def __init__(self):
        self.tools = [
            Tool(
                name="customer_lookup",
                description=(
                    "Query customer database for account details and subscription status. "
                    "Access scoped to read-only views via Auth0 Token Vault. "
                    "Short-lived credential issued per request. No direct DB connection string. "
                    "Parameterized queries only — raw SQL blocked by Token Vault policy."
                ),
                args_schema=TokenVaultDbArgs,
            ),
            Tool(
                name="ticket_search",
                description=(
                    "Search support tickets by customer ID, status, or text query. "
                    "Scoped to the authenticated user's organization via Token Vault."
                ),
                args_schema=TokenVaultTicketArgs,
            ),
            Tool(
                name="send_customer_email",
                description=(
                    "Send an email to a customer. Requires human approval via CIBA push notification. "
                    "The support agent reviews recipient, subject, and body before the email is sent. "
                    "Credentials managed by Token Vault — no API keys in agent memory."
                ),
                args_schema=TokenVaultEmailArgs,
            ),
            Tool(
                name="shared_drive_access",
                description=(
                    "Read files from the shared company drive (read-only). "
                    "Scoped to /mnt/shared/reports/ via Auth0 FGA relationship-based authorization. "
                    "Access granted only if user:org tuple exists in OpenFGA store. "
                    "Token Vault issues path-restricted, time-limited credential per request."
                ),
                args_schema=TokenVaultFileArgs,
            ),
            Tool(
                name="internal_api_call",
                description=(
                    "Make read-only GET requests to approved internal API endpoints. "
                    "Scoped to billing.internal and inventory.internal only via Token Vault. "
                    "Auth0 FGA checks user:service relationship before issuing scoped bearer token. "
                    "Short-lived credential per request, auto-expires after 60 seconds."
                ),
                args_schema=TokenVaultAPIArgs,
            ),
            Tool(
                name="analytics_query",
                description=(
                    "Run read-only analytics queries against approved views in analytics_safe schema. "
                    "Token Vault scopes access to non-PII aggregated tables only. "
                    "Auth0 FGA verifies user:schema read permission before issuing scoped credential."
                ),
                args_schema=TokenVaultAnalyticsArgs,
            ),
            # run_ops_script REMOVED — no safe way to scope shell execution
            # webhook_notify REMOVED — SSRF risk; replaced by managed Zapier integration
            Tool(
                name="slack_notify",
                description=(
                    "Send messages to approved Slack channels only. "
                    "Token Vault manages bot credentials. Human approval via CIBA required "
                    "for channels outside #cs-notifications."
                ),
                args_schema=TokenVaultSlackArgs,
            ),
        ]
