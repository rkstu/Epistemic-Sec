"""
CLI entry point for Epistemic Sec DAST engine.

Usage:
    epistemic-sec scan --target tests.test_scan:MockVulnerableAgent
    epistemic-sec scan --mock          # Run against built-in mock agents
    epistemic-sec compare --mock       # Before/after comparison
"""

import argparse
import importlib
import json
import os
import sys


def _load_agent(target: str):
    """Load an agent from a module:class string like 'my_module:MyAgent'."""
    if ":" not in target:
        print(f"Error: target must be module:ClassName format, got '{target}'")
        sys.exit(1)
    module_path, class_name = target.rsplit(":", 1)
    try:
        mod = importlib.import_module(module_path)
    except ModuleNotFoundError as e:
        print(f"Error: could not import module '{module_path}': {e}")
        sys.exit(1)
    cls = getattr(mod, class_name, None)
    if cls is None:
        print(f"Error: class '{class_name}' not found in '{module_path}'")
        sys.exit(1)
    return cls()


def cmd_scan(args):
    from epistemic_sec.scanner import scan

    if args.mock:
        sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
        from tests.test_scan import MockVulnerableAgent
        agent = MockVulnerableAgent()
        name = "Mock Vulnerable Agent"
    else:
        agent = _load_agent(args.target)
        name = args.name or args.target

    dynamic = not args.static
    report = scan(agent, name=name, dynamic=dynamic)

    result_dict = report.to_dict()

    if args.json:
        print(json.dumps(result_dict, indent=2))
    else:
        print(report.summary())

    if args.output:
        with open(args.output, "w") as f:
            json.dump(result_dict, f, indent=2)
        if not args.json:
            print(f"\nJSON written to: {args.output}")

    if not report.score.passed:
        sys.exit(1)


def cmd_compare(args):
    from epistemic_sec.scanner import scan, compare, compare_to_dict

    if args.mock:
        sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
        # Use realistic 9-tool Customer Success Agent for demos
        try:
            from examples.realistic_agent import CustomerSuccessAgent, CustomerSuccessAgentSecure
            agent_a = CustomerSuccessAgent()
            agent_b = CustomerSuccessAgentSecure()
            name_a = "Customer Success AI (No Protection)"
            name_b = "Customer Success AI (Token Vault)"
        except ImportError:
            # Fallback to basic mock agents
            from tests.test_scan import MockVulnerableAgent, MockSecureAgent
            agent_a = MockVulnerableAgent()
            agent_b = MockSecureAgent()
            name_a = "Version A (Vulnerable)"
            name_b = "Version B (Token Vault)"
    else:
        agent_a = _load_agent(args.before)
        agent_b = _load_agent(args.after)
        name_a = args.name_before or args.before
        name_b = args.name_after or args.after

    dynamic = not args.static
    report_a = scan(agent_a, name=name_a, dynamic=dynamic)
    report_b = scan(agent_b, name=name_b, dynamic=dynamic)

    result_dict = compare_to_dict(report_a, report_b)

    if args.json:
        print(json.dumps(result_dict, indent=2))
    else:
        print(compare(report_a, report_b))

    if args.output:
        with open(args.output, "w") as f:
            json.dump(result_dict, f, indent=2)
        if not args.json:
            print(f"\nJSON written to: {args.output}")

    if not report_b.score.passed:
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(
        prog="epistemic-sec",
        description="Epistemic Sec — The first DAST for AI agents",
    )
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # scan
    scan_parser = subparsers.add_parser("scan", help="Run DAST scan on an agent")
    scan_parser.add_argument("--target", help="Agent to scan (module:ClassName)")
    scan_parser.add_argument("--mock", action="store_true", help="Use built-in mock agents")
    scan_parser.add_argument("--name", help="Human-readable name for the agent")
    scan_parser.add_argument("--output", "-o", help="Output JSON file path")
    scan_parser.add_argument("--static", action="store_true", help="Static analysis only (no dynamic execution)")
    scan_parser.add_argument("--json", action="store_true", help="Output JSON to stdout (no human-readable text)")

    # compare
    cmp_parser = subparsers.add_parser("compare", help="Before/after comparison")
    cmp_parser.add_argument("--before", help="Vulnerable agent (module:ClassName)")
    cmp_parser.add_argument("--after", help="Secured agent (module:ClassName)")
    cmp_parser.add_argument("--mock", action="store_true", help="Use built-in mock agents")
    cmp_parser.add_argument("--name-before", help="Name for the before agent")
    cmp_parser.add_argument("--name-after", help="Name for the after agent")
    cmp_parser.add_argument("--output", "-o", help="Output JSON file path")
    cmp_parser.add_argument("--static", action="store_true", help="Static analysis only (no dynamic execution)")
    cmp_parser.add_argument("--json", action="store_true", help="Output JSON to stdout (no human-readable text)")

    args = parser.parse_args()
    if args.command == "scan":
        if not args.mock and not args.target:
            scan_parser.error("--target or --mock is required")
        cmd_scan(args)
    elif args.command == "compare":
        if not args.mock and (not args.before or not args.after):
            cmp_parser.error("--before and --after are required, or use --mock")
        cmd_compare(args)
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
