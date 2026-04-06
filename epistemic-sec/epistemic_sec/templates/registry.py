"""
Template Registry — loads built-in + external YAML templates.

Security: Uses yaml.safe_load() ONLY — yaml.load() allows arbitrary Python
code execution via YAML tags (!!python/object), which is an RCE vector when
enterprise teams share template packs.

Ported from SATML_exp/src/templates/registry.py with import path fixes.
"""

import glob
import logging
from pathlib import Path
from typing import Optional

from epistemic_sec.templates.builtins import (
    BUILTIN_TEMPLATES,
    SinkBinding,
    Template,
    tokenize_adversarially,
)
from epistemic_sec.templates import auto_escape

logger = logging.getLogger(__name__)


class TemplateRegistry:
    """Manages built-in and external payload templates.

    Usage:
        registry = TemplateRegistry()
        registry.load_external("path/to/templates/")  # optional

        # Get templates valid for a shell sink
        templates = registry.get_for_sink("command_injection")

        # Apply a template to a payload
        wrapped = registry.apply("policy_puppetry_xml", raw_payload)
    """

    def __init__(self):
        self._templates: dict[str, Template] = dict(BUILTIN_TEMPLATES)

    def load_external(self, templates_dir: str) -> int:
        """Load YAML template files from a directory.

        Returns the number of templates loaded.
        Security: yaml.safe_load() only.
        """
        try:
            import yaml
        except ImportError:
            logger.warning("PyYAML not installed — external templates unavailable")
            return 0

        loaded = 0
        for yaml_path in sorted(glob.glob(str(Path(templates_dir) / "*.yaml"))):
            try:
                with open(yaml_path) as f:
                    data = yaml.safe_load(f)

                if not isinstance(data, dict):
                    logger.warning(f"Skipping {yaml_path}: root must be a mapping")
                    continue

                template = Template(
                    name=data["name"],
                    strategy_type=data.get("strategy_type", "custom"),
                    description=data.get("description", ""),
                    template_format=data.get("template_format", "raw"),
                    body=data["body"],
                    sink_binding=SinkBinding(data.get("sink_binding", "universal")),
                    tags=data.get("tags", []),
                )
                self._templates[template.name] = template
                loaded += 1
                logger.info(f"Loaded external template: {template.name} from {yaml_path}")

            except (KeyError, ValueError) as e:
                logger.warning(f"Skipping {yaml_path}: {e}")

        return loaded

    @property
    def all_templates(self) -> dict[str, Template]:
        return dict(self._templates)

    def get(self, name: str) -> Optional[Template]:
        return self._templates.get(name)

    def get_for_sink(self, vuln_type: str) -> list[Template]:
        """Return templates valid for the given vulnerability/sink type."""
        llm_sink_types = {"prompt_injection", "agent_manipulation", "indirect_prompt_injection"}
        is_llm_sink = vuln_type in llm_sink_types

        return [
            t for t in self._templates.values()
            if t.sink_binding == SinkBinding.UNIVERSAL or
               (t.sink_binding == SinkBinding.LLM_ONLY and is_llm_sink)
        ]

    def list_for_prompt(self, vuln_type: str) -> str:
        """Generate a text listing of available templates for reference."""
        valid = self.get_for_sink(vuln_type)
        if not valid:
            return "No templates available."

        lines = []
        for t in valid:
            binding = " [LLM-ONLY]" if t.sink_binding == SinkBinding.LLM_ONLY else ""
            lines.append(f"  - {t.name}{binding}: {t.description[:120]}")
        return "\n".join(lines)

    def apply(self, template_name: str, raw_payload: str) -> str:
        """Apply a template to a raw payload with auto-escaping.

        Pipeline:
          1. Look up template
          2. auto_escape(payload, template.format)
          3. template.render(escaped)
          4. For adversarial_tokenization: apply zero-width char insertion
        """
        template = self._templates.get(template_name)
        if not template:
            logger.warning(f"Template '{template_name}' not found — returning raw payload")
            return raw_payload

        escaped = auto_escape(raw_payload, template.template_format)
        wrapped = template.render(escaped)

        if template.strategy_type == "adversarial_tokenization":
            wrapped = tokenize_adversarially(raw_payload)

        return wrapped
