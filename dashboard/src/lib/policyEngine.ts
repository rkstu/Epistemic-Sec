// Policy Engine — enforces scope-level rules between agents and Token Vault
//
// This is the core differentiator. Instead of just observing what scopes
// agents have, Epistemic Sec ENFORCES least-privilege at the token exchange layer.
//
// Policy actions:
//   "allow"     — scope is permitted, token exchange proceeds
//   "block"     — scope is denied, request fails before token exchange
//   "downgrade" — scope is replaced with a safer alternative

export type PolicyAction = "allow" | "block" | "downgrade";

export interface ScopePolicy {
  scope: string;
  action: PolicyAction;
  downgradeTarget?: string; // only used when action is "downgrade"
  reason?: string;
}

export interface PolicyDecision {
  originalScopes: string[];
  approvedScopes: string[];
  blockedScopes: string[];
  downgradedScopes: Array<{ from: string; to: string }>;
  allowed: boolean;
  summary: string;
}

// Default policies — sensible out-of-the-box protection
const DEFAULT_POLICIES: ScopePolicy[] = [
  // Critical scopes — block by default
  {
    scope: "delete_repo",
    action: "block",
    reason: "Repository deletion is irreversible. No agent should have this.",
  },
  {
    scope: "admin:org",
    action: "block",
    reason: "Full org admin access is never needed by an agent.",
  },
  {
    scope: "admin",
    action: "block",
    reason: "Full Slack workspace admin. Agents don't need this.",
  },

  // High-risk scopes — downgrade to safer alternatives
  {
    scope: "repo",
    action: "downgrade",
    downgradeTarget: "repo:status",
    reason: "Full repo access downgraded to read-only status checks.",
  },
  {
    scope: "https://www.googleapis.com/auth/drive",
    action: "downgrade",
    downgradeTarget: "https://www.googleapis.com/auth/drive.readonly",
    reason: "Full Drive access downgraded to read-only.",
  },
  {
    scope: "https://mail.google.com/",
    action: "downgrade",
    downgradeTarget: "https://www.googleapis.com/auth/gmail.readonly",
    reason: "Full Gmail access downgraded to read-only.",
  },
  {
    scope: "https://www.googleapis.com/auth/gmail.send",
    action: "downgrade",
    downgradeTarget: "https://www.googleapis.com/auth/gmail.readonly",
    reason: "Send access downgraded to read-only.",
  },
  {
    scope: "https://www.googleapis.com/auth/calendar",
    action: "downgrade",
    downgradeTarget: "https://www.googleapis.com/auth/calendar.readonly",
    reason: "Calendar write access downgraded to read-only.",
  },
  {
    scope: "admin:repo_hook",
    action: "downgrade",
    downgradeTarget: "read:repo_hook",
    reason: "Webhook admin downgraded to read-only.",
  },
  {
    scope: "write:packages",
    action: "downgrade",
    downgradeTarget: "read:packages",
    reason: "Package upload downgraded to read-only.",
  },
  {
    scope: "chat:write",
    action: "downgrade",
    downgradeTarget: "chat:write:bot",
    reason: "User-impersonation messaging downgraded to bot messaging.",
  },
  {
    scope: "user",
    action: "downgrade",
    downgradeTarget: "read:user",
    reason: "Full user profile write downgraded to read-only.",
  },

  // Safe scopes — allow
  {
    scope: "read:user",
    action: "allow",
  },
  {
    scope: "user:email",
    action: "allow",
  },
  {
    scope: "repo:status",
    action: "allow",
  },
  {
    scope: "public_repo",
    action: "allow",
  },
  {
    scope: "openid",
    action: "allow",
  },
  {
    scope: "email",
    action: "allow",
  },
  {
    scope: "profile",
    action: "allow",
  },
  {
    scope: "https://www.googleapis.com/auth/gmail.readonly",
    action: "allow",
  },
  {
    scope: "https://www.googleapis.com/auth/drive.readonly",
    action: "allow",
  },
  {
    scope: "https://www.googleapis.com/auth/calendar.readonly",
    action: "allow",
  },
  {
    scope: "https://www.googleapis.com/auth/contacts.readonly",
    action: "allow",
  },
  {
    scope: "channels:read",
    action: "allow",
  },
  {
    scope: "files:read",
    action: "allow",
  },
  {
    scope: "users:read",
    action: "allow",
  },
  {
    scope: "identity.basic",
    action: "allow",
  },
  {
    scope: "read:repo_hook",
    action: "allow",
  },
  {
    scope: "read:packages",
    action: "allow",
  },
  {
    scope: "chat:write:bot",
    action: "allow",
  },
];

// In-memory policy store (per server instance)
let policies: ScopePolicy[] = [...DEFAULT_POLICIES];

export function getPolicies(): ScopePolicy[] {
  return policies;
}

export function setPolicies(newPolicies: ScopePolicy[]): void {
  policies = newPolicies;
}

export function updatePolicy(scope: string, action: PolicyAction, downgradeTarget?: string): void {
  const idx = policies.findIndex((p) => p.scope === scope);
  if (idx >= 0) {
    policies[idx] = { ...policies[idx], action, downgradeTarget };
  } else {
    policies.push({ scope, action, downgradeTarget });
  }
}

export function resetPolicies(): void {
  policies = [...DEFAULT_POLICIES];
}

// The core enforcement function — evaluate scopes against policies
export function enforcePolicy(requestedScopes: string[]): PolicyDecision {
  const approvedScopes: string[] = [];
  const blockedScopes: string[] = [];
  const downgradedScopes: Array<{ from: string; to: string }> = [];

  for (const scope of requestedScopes) {
    const policy = policies.find((p) => p.scope === scope);

    if (!policy) {
      // Unknown scope — allow by default but could be flagged
      approvedScopes.push(scope);
      continue;
    }

    switch (policy.action) {
      case "allow":
        approvedScopes.push(scope);
        break;
      case "block":
        blockedScopes.push(scope);
        break;
      case "downgrade":
        if (policy.downgradeTarget) {
          approvedScopes.push(policy.downgradeTarget);
          downgradedScopes.push({ from: scope, to: policy.downgradeTarget });
        } else {
          approvedScopes.push(scope);
        }
        break;
    }
  }

  const allowed = blockedScopes.length === 0;

  let summary: string;
  if (blockedScopes.length > 0 && downgradedScopes.length > 0) {
    summary = `Blocked ${blockedScopes.length} scope(s), downgraded ${downgradedScopes.length} scope(s)`;
  } else if (blockedScopes.length > 0) {
    summary = `Blocked ${blockedScopes.length} scope(s): ${blockedScopes.join(", ")}`;
  } else if (downgradedScopes.length > 0) {
    summary = `Approved with ${downgradedScopes.length} downgrade(s): ${downgradedScopes.map((d) => `${d.from}→${d.to}`).join(", ")}`;
  } else {
    summary = `All ${approvedScopes.length} scope(s) approved`;
  }

  return {
    originalScopes: requestedScopes,
    approvedScopes,
    blockedScopes,
    downgradedScopes,
    allowed,
    summary,
  };
}
