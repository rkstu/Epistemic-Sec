// Mock activity log data — realistic agent API call history

export interface ActivityEntry {
  id: string;
  timestamp: string;
  provider: string;
  providerLabel: string;
  action: string;
  scopes: string[];
  status: "success" | "blocked" | "error";
  agentName: string;
  details?: string;
}

function minutesAgo(n: number): string {
  return new Date(Date.now() - n * 60 * 1000).toISOString();
}

export const MOCK_ACTIVITY: ActivityEntry[] = [
  {
    id: "act-001",
    timestamp: minutesAgo(2),
    provider: "google-oauth2",
    providerLabel: "Google",
    action: "List emails in inbox",
    scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
    status: "success",
    agentName: "Email Summarizer",
    details: "Retrieved 25 messages for daily digest",
  },
  {
    id: "act-002",
    timestamp: minutesAgo(5),
    provider: "github",
    providerLabel: "GitHub",
    action: "Read open pull requests",
    scopes: ["repo:status", "read:user"],
    status: "success",
    agentName: "Code Review Bot",
    details: "Fetched 7 open PRs from main repository",
  },
  {
    id: "act-003",
    timestamp: minutesAgo(12),
    provider: "google-oauth2",
    providerLabel: "Google",
    action: "Read calendar events",
    scopes: ["https://www.googleapis.com/auth/calendar.readonly"],
    status: "success",
    agentName: "Scheduling Assistant",
    details: "Checked availability for next 7 days",
  },
  {
    id: "act-004",
    timestamp: minutesAgo(18),
    provider: "github",
    providerLabel: "GitHub",
    action: "Attempted: delete repository",
    scopes: ["delete_repo"],
    status: "blocked",
    agentName: "Code Review Bot",
    details: "Request blocked — delete_repo scope flagged as high risk",
  },
  {
    id: "act-005",
    timestamp: minutesAgo(31),
    provider: "google-oauth2",
    providerLabel: "Google",
    action: "Send email",
    scopes: ["https://www.googleapis.com/auth/gmail.send"],
    status: "success",
    agentName: "Email Summarizer",
    details: "Sent weekly summary to user",
  },
  {
    id: "act-006",
    timestamp: minutesAgo(45),
    provider: "github",
    providerLabel: "GitHub",
    action: "List repository files",
    scopes: ["public_repo"],
    status: "success",
    agentName: "Code Review Bot",
    details: "Scanned 3 repositories for open issues",
  },
  {
    id: "act-007",
    timestamp: minutesAgo(62),
    provider: "google-oauth2",
    providerLabel: "Google",
    action: "Access Drive files",
    scopes: ["https://www.googleapis.com/auth/drive"],
    status: "success",
    agentName: "Document Analyzer",
    details: "Read 12 files from project folder",
  },
  {
    id: "act-008",
    timestamp: minutesAgo(78),
    provider: "google-oauth2",
    providerLabel: "Google",
    action: "Update calendar event",
    scopes: ["https://www.googleapis.com/auth/calendar"],
    status: "success",
    agentName: "Scheduling Assistant",
    details: "Rescheduled team standup",
  },
  {
    id: "act-009",
    timestamp: minutesAgo(95),
    provider: "github",
    providerLabel: "GitHub",
    action: "Post comment on issue",
    scopes: ["public_repo"],
    status: "error",
    agentName: "Code Review Bot",
    details: "Rate limit exceeded — retry in 60 seconds",
  },
  {
    id: "act-010",
    timestamp: minutesAgo(120),
    provider: "google-oauth2",
    providerLabel: "Google",
    action: "Search emails",
    scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
    status: "success",
    agentName: "Email Summarizer",
    details: 'Searched for emails matching "invoice OR receipt"',
  },
];
