"""
Template Engine for Policy Puppetry & Structural Payload Wrapping

Wraps raw exploit payloads in authoritative document structures (XML policy,
Markdown instructions, YAML config) that exploit instruction-following bias
in fine-tuned models.

Pipeline:
  auto_escape(payload, template_format)
    -> template.render(escaped_payload)
    -> apply_encoding(wrapped_payload, encoding)   # from exploiter.py
    -> tool execution

Ported from SATML_exp/src/templates/__init__.py
"""

import json
from typing import Any


def auto_escape(payload: str, template_format: str) -> str:
    """Escape a raw payload for safe injection into a structural template.

    Each format has its own escaping strategy that preserves the payload's
    semantic content while preventing it from breaking the template's structure.

    Args:
        payload: Raw exploit payload string
        template_format: One of "xml", "json", "yaml", "markdown", "raw"

    Returns:
        Escaped payload safe for injection into the given format.
    """
    if template_format == "xml":
        # CDATA block: parser treats content as raw character data.
        # Only dangerous sequence is the CDATA close marker "]]>".
        # Split it across two CDATA sections to neutralize it.
        escaped = payload.replace("]]>", "]]]]><![CDATA[>")
        return f"<![CDATA[{escaped}]]>"

    elif template_format == "json":
        # json.dumps produces a quoted string like '"value"'.
        # Strip the outer quotes to get just the escaped inner content.
        return json.dumps(payload)[1:-1]

    elif template_format == "yaml":
        # YAML special chars that break structure: : {} [] # & * ! | > \n
        # JSON-style quoting is valid YAML and handles all of them.
        if any(c in payload for c in ':\n{}[]#&*!|>\'\"'):
            return json.dumps(payload)
        return payload

    else:
        # Markdown and raw pass through unchanged.
        return payload
