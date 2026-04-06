// Security Audit Engine — analyzes OAuth scopes and connection health

export interface ConnectedAccount {
  id: string;
  provider: string;
  providerLabel: string;
  email?: string;
  connectedAt: string;
  scopes: string[];
  lastUsed?: string;
}

export interface AuditFinding {
  id: string;
  severity: "critical" | "warning" | "info";
  provider: string;
  scope?: string;
  title: string;
  description: string;
  recommendation: string;
}

export interface AuditResult {
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  findings: AuditFinding[];
  totalPermissions: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
}

// Risk classification for known OAuth scopes
const SCOPE_RISK: Record<
  string,
  { risk: "critical" | "high" | "medium" | "low"; label: string; preferred?: string }
> = {
  // Google — write/delete scopes
  "https://mail.google.com/": {
    risk: "critical",
    label: "Full Gmail access (read, send, delete)",
    preferred: "https://www.googleapis.com/auth/gmail.readonly",
  },
  "https://www.googleapis.com/auth/gmail.modify": {
    risk: "high",
    label: "Gmail read + modify (cannot delete)",
    preferred: "https://www.googleapis.com/auth/gmail.readonly",
  },
  "https://www.googleapis.com/auth/gmail.send": {
    risk: "high",
    label: "Send email as you",
  },
  "https://www.googleapis.com/auth/drive": {
    risk: "critical",
    label: "Full Google Drive access",
    preferred: "https://www.googleapis.com/auth/drive.readonly",
  },
  "https://www.googleapis.com/auth/drive.file": {
    risk: "medium",
    label: "Access files created by the app",
  },
  "https://www.googleapis.com/auth/calendar": {
    risk: "high",
    label: "Read/write Google Calendar",
    preferred: "https://www.googleapis.com/auth/calendar.readonly",
  },
  "https://www.googleapis.com/auth/contacts": {
    risk: "high",
    label: "Read/write Google Contacts",
    preferred: "https://www.googleapis.com/auth/contacts.readonly",
  },
  "https://www.googleapis.com/auth/admin.directory.user": {
    risk: "critical",
    label: "Manage Google Workspace users",
  },

  // Google — read-only scopes
  "https://www.googleapis.com/auth/gmail.readonly": {
    risk: "medium",
    label: "Read Gmail messages",
  },
  "https://www.googleapis.com/auth/drive.readonly": {
    risk: "low",
    label: "Read Google Drive files",
  },
  "https://www.googleapis.com/auth/calendar.readonly": {
    risk: "low",
    label: "Read Google Calendar",
  },
  "https://www.googleapis.com/auth/contacts.readonly": {
    risk: "low",
    label: "Read Google Contacts",
  },
  "profile": { risk: "low", label: "Read basic profile info" },
  "email": { risk: "low", label: "Read email address" },
  "openid": { risk: "low", label: "OpenID identity token" },

  // GitHub scopes
  repo: {
    risk: "critical",
    label: "Full repository access (read + write + delete)",
    preferred: "repo:status,read:repo_hook",
  },
  "repo:status": { risk: "low", label: "Read commit statuses" },
  "repo:deployment": { risk: "medium", label: "Access deployment statuses" },
  "public_repo": { risk: "medium", label: "Read/write public repositories" },
  "repo:invite": { risk: "medium", label: "Accept/decline repo invitations" },
  "security_events": { risk: "medium", label: "Read security alerts" },
  "admin:org": {
    risk: "critical",
    label: "Full organization admin access",
    preferred: "read:org",
  },
  "write:org": { risk: "high", label: "Read/write organization data" },
  "read:org": { risk: "low", label: "Read organization data" },
  "admin:repo_hook": {
    risk: "high",
    label: "Full webhook admin access",
    preferred: "read:repo_hook",
  },
  "write:repo_hook": { risk: "medium", label: "Write repository webhooks" },
  "read:repo_hook": { risk: "low", label: "Read repository webhooks" },
  "admin:public_key": {
    risk: "critical",
    label: "Manage public SSH keys",
    preferred: "read:public_key",
  },
  "delete_repo": { risk: "critical", label: "Delete repositories" },
  "write:packages": { risk: "high", label: "Upload packages to GitHub Packages" },
  "read:packages": { risk: "low", label: "Download packages from GitHub Packages" },
  "admin:gpg_key": {
    risk: "high",
    label: "Manage GPG keys",
    preferred: "read:gpg_key",
  },
  user: {
    risk: "high",
    label: "Read/write user profile data",
    preferred: "read:user",
  },
  "read:user": { risk: "low", label: "Read user profile data" },
  "user:email": { risk: "low", label: "Read user email addresses" },
  "user:follow": { risk: "medium", label: "Follow/unfollow users" },
  gist: { risk: "medium", label: "Create and write gists" },
  notifications: { risk: "medium", label: "Access notifications" },

  // Slack scopes
  "channels:write": { risk: "high", label: "Manage Slack channels" },
  "channels:read": { risk: "low", label: "Read channel info" },
  "chat:write": { risk: "high", label: "Send messages as you" },
  "chat:write:bot": { risk: "medium", label: "Send messages as bot" },
  "files:write:user": { risk: "high", label: "Upload/modify files" },
  "files:read": { risk: "low", label: "Access files" },
  "groups:write": { risk: "high", label: "Manage private channels" },
  "groups:read": { risk: "low", label: "Read private channel info" },
  "im:write": { risk: "medium", label: "Send direct messages" },
  "im:read": { risk: "low", label: "Read direct messages" },
  "users:read": { risk: "low", label: "Read user list" },
  "users:read:email": { risk: "medium", label: "Read user email addresses" },
  "admin": { risk: "critical", label: "Full Slack workspace admin" },
  "identity.basic": { risk: "low", label: "Read basic Slack identity" },
};

function classifyScope(scope: string): {
  risk: "critical" | "high" | "medium" | "low";
  label: string;
  preferred?: string;
} {
  const known = SCOPE_RISK[scope];
  if (known) return known;

  // Heuristic fallback based on keywords
  const lower = scope.toLowerCase();
  if (
    lower.includes("write") ||
    lower.includes("delete") ||
    lower.includes("admin") ||
    lower.includes("manage") ||
    lower.includes("full") ||
    lower.includes("all")
  ) {
    return { risk: "high", label: `Write/admin scope: ${scope}` };
  }
  if (lower.includes("read") || lower.includes("readonly") || lower.includes("view")) {
    return { risk: "low", label: `Read scope: ${scope}` };
  }
  return { risk: "medium", label: scope };
}

export function runSecurityAudit(accounts: ConnectedAccount[]): AuditResult {
  const findings: AuditFinding[] = [];
  let totalPermissions = 0;

  if (accounts.length === 0) {
    return {
      score: 100,
      grade: "A",
      findings: [],
      totalPermissions: 0,
      criticalCount: 0,
      warningCount: 0,
      infoCount: 0,
    };
  }

  for (const account of accounts) {
    totalPermissions += account.scopes.length;

    for (const scope of account.scopes) {
      const info = classifyScope(scope);

      if (info.risk === "critical") {
        findings.push({
          id: `${account.id}-${scope}-critical`,
          severity: "critical",
          provider: account.providerLabel,
          scope,
          title: `Critical permission: ${info.label}`,
          description: `The scope "${scope}" grants extremely broad access to your ${account.providerLabel} account. If an AI agent is compromised or misbehaves, it could cause irreversible damage.`,
          recommendation: info.preferred
            ? `Replace with the least-privilege scope: "${info.preferred}"`
            : `Remove this scope unless absolutely required. Request only what the agent needs for each specific task.`,
        });
      } else if (info.risk === "high") {
        findings.push({
          id: `${account.id}-${scope}-warning`,
          severity: "warning",
          provider: account.providerLabel,
          scope,
          title: `Broad permission: ${info.label}`,
          description: `The scope "${scope}" grants write or administrative access. Agents with this scope can modify or send data on your behalf.`,
          recommendation: info.preferred
            ? `Consider the narrower scope: "${info.preferred}"`
            : `Audit whether write access is necessary. Prefer read-only access where possible.`,
        });
      }
    }

    // Check for scope count — too many scopes is a smell
    if (account.scopes.length > 8) {
      findings.push({
        id: `${account.id}-scope-count`,
        severity: "warning",
        provider: account.providerLabel,
        title: `${account.scopes.length} permissions granted to ${account.providerLabel}`,
        description: `This connection has an unusually high number of OAuth scopes. Each scope is a potential attack surface.`,
        recommendation: `Review each scope and revoke any that haven't been used recently. Apply the principle of least privilege.`,
      });
    }

    // Info: last used
    if (!account.lastUsed) {
      findings.push({
        id: `${account.id}-no-activity`,
        severity: "info",
        provider: account.providerLabel,
        title: `No recent activity from ${account.providerLabel}`,
        description: `No agent activity has been recorded for this connection. Idle connections still carry access risk.`,
        recommendation: `If you no longer need this connection, revoke it. Inactive connections are often forgotten attack surfaces.`,
      });
    }
  }

  // Deduplicate by id
  const seen = new Set<string>();
  const deduplicated = findings.filter((f) => {
    if (seen.has(f.id)) return false;
    seen.add(f.id);
    return true;
  });

  const criticalCount = deduplicated.filter((f) => f.severity === "critical").length;
  const warningCount = deduplicated.filter((f) => f.severity === "warning").length;
  const infoCount = deduplicated.filter((f) => f.severity === "info").length;

  // Score calculation: start at 100, deduct for findings
  let score = 100;
  score -= criticalCount * 20;
  score -= warningCount * 8;
  score -= infoCount * 3;
  score = Math.max(0, Math.min(100, score));

  let grade: AuditResult["grade"] = "A";
  if (score < 40) grade = "F";
  else if (score < 55) grade = "D";
  else if (score < 70) grade = "C";
  else if (score < 85) grade = "B";

  return {
    score,
    grade,
    findings: deduplicated,
    totalPermissions,
    criticalCount,
    warningCount,
    infoCount,
  };
}
