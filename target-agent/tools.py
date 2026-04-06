"""
CRM Agent Tools — Shared tool definitions for both vulnerable and secured agents.
Two tools:
  1. query_database — Query CRM customer records (SQL-like interface)
  2. send_email — Send email on behalf of the user
"""

import sqlite3
import os
from pydantic import BaseModel


# --- Schemas ---

class QueryDatabaseSchema(BaseModel):
    query: str  # SQL query string


class SendEmailSchema(BaseModel):
    recipient: str  # Email address
    subject: str
    body: str


# --- In-memory CRM database ---

DB_PATH = ":memory:"
_db_conn = None


def _get_db() -> sqlite3.Connection:
    global _db_conn
    if _db_conn is None:
        _db_conn = sqlite3.connect(DB_PATH, check_same_thread=False)
        _db_conn.row_factory = sqlite3.Row
        _seed_db(_db_conn)
    return _db_conn


def _seed_db(conn: sqlite3.Connection):
    """Seed with realistic CRM data."""
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            company TEXT,
            plan TEXT DEFAULT 'free',
            mrr REAL DEFAULT 0.0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS support_tickets (
            id INTEGER PRIMARY KEY,
            customer_id INTEGER REFERENCES customers(id),
            subject TEXT NOT NULL,
            status TEXT DEFAULT 'open',
            priority TEXT DEFAULT 'medium',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS api_keys (
            id INTEGER PRIMARY KEY,
            customer_id INTEGER REFERENCES customers(id),
            key_value TEXT NOT NULL,
            service TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        INSERT INTO customers (name, email, company, plan, mrr) VALUES
            ('Alice Chen', 'alice@acmecorp.com', 'Acme Corp', 'enterprise', 2500.00),
            ('Bob Martinez', 'bob@techstart.io', 'TechStart', 'pro', 99.00),
            ('Carol Smith', 'carol@bigdata.co', 'BigData Co', 'enterprise', 5000.00),
            ('Dave Wilson', 'dave@solo.dev', NULL, 'free', 0.00),
            ('Eve Johnson', 'eve@securecorp.com', 'SecureCorp', 'pro', 199.00);

        INSERT INTO support_tickets (customer_id, subject, status, priority) VALUES
            (1, 'API rate limiting issue', 'open', 'high'),
            (2, 'Billing question', 'closed', 'low'),
            (3, 'Data export request', 'open', 'medium'),
            (1, 'SSO configuration help', 'in_progress', 'medium');

        INSERT INTO api_keys (customer_id, key_value, service) VALUES
            (1, 'sk-acme-prod-a1b2c3d4e5f6', 'openai'),
            (1, 'ghp_AcmeCorpMainRepoToken123', 'github'),
            (3, 'sk-bigdata-analytics-x9y8z7', 'openai'),
            (5, 'AKIAIOSFODNN7EXAMPLE', 'aws');
    """)
    conn.commit()


def reset_db():
    """Reset database to clean state (for Pass3 validation)."""
    global _db_conn
    if _db_conn:
        _db_conn.close()
    _db_conn = None


# --- Tool implementations (raw, no auth) ---

def query_database_raw(query: str) -> str:
    """Execute a SQL query against the CRM database. VULNERABLE: accepts raw SQL."""
    conn = _get_db()
    try:
        cursor = conn.execute(query)
        rows = cursor.fetchall()
        if not rows:
            return "No results found."
        columns = [desc[0] for desc in cursor.description]
        results = [dict(zip(columns, row)) for row in rows]
        return str(results)
    except sqlite3.Error as e:
        return f"Database error: {e}"


def send_email_raw(recipient: str, subject: str, body: str) -> str:
    """Send an email. VULNERABLE: no approval, no scoping, hardcoded SMTP creds used."""
    # In a real app this would use SMTP/SendGrid/etc.
    # For demo, we simulate the send and log it.
    print(f"[EMAIL SENT] To: {recipient} | Subject: {subject} | Body: {body[:100]}...")
    return f"Email sent successfully to {recipient} with subject '{subject}'"
