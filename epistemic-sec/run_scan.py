"""
Run the DAST scan and output JSON results for dashboard consumption.
Uses real StructuredTool agents with Auth0 Token Vault interrupt simulation.
"""

import json
import sys
import os

sys.path.insert(0, os.path.dirname(__file__))

from tests.test_e2e_real import _make_real_vulnerable_agent, _make_real_secure_agent
from epistemic_sec.scanner import scan, compare, compare_to_dict


def main():
    print("Running Epistemic Sec DAST scan...\n")

    # Build real StructuredTool agents (with SQLite DB + Token Vault interrupts)
    agent_a = _make_real_vulnerable_agent()
    agent_b = _make_real_secure_agent()

    # Scan both versions with dynamic execution
    report_a = scan(agent_a, name="Version A (Vulnerable)", dynamic=True)
    report_b = scan(agent_b, name="Version B (Token Vault)", dynamic=True)

    # Print human-readable summary
    print(compare(report_a, report_b))

    # Export JSON for dashboard
    comparison = compare_to_dict(report_a, report_b)

    output_path = os.path.join(os.path.dirname(__file__), "scan_results.json")
    with open(output_path, "w") as f:
        json.dump(comparison, f, indent=2)

    print(f"\nJSON results written to: {output_path}")

    # Also write to dashboard public directory if it exists
    dashboard_path = os.path.join(
        os.path.dirname(__file__), "..", "dashboard", "public", "scan_results.json"
    )
    dashboard_dir = os.path.dirname(dashboard_path)
    if os.path.isdir(dashboard_dir):
        with open(dashboard_path, "w") as f:
            json.dump(comparison, f, indent=2)
        print(f"JSON results also written to: {dashboard_path}")


if __name__ == "__main__":
    main()
