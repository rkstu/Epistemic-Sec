#!/usr/bin/env python3
"""Generate the Epistemic Sec architecture diagram."""

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

# ---------------------------------------------------------------------------
# Palette
# ---------------------------------------------------------------------------
BLUE_DARK = "#1a3a5c"
BLUE_MED = "#2b6cb0"
BLUE_LIGHT = "#bee3f8"
BLUE_BOX = "#dbeafe"

RED_DARK = "#9b2c2c"
RED_MED = "#e53e3e"
RED_LIGHT = "#fed7d7"
RED_BOX = "#fff5f5"

GREEN_DARK = "#276749"
GREEN_MED = "#38a169"
GREEN_LIGHT = "#c6f6d5"
GREEN_BOX = "#f0fff4"

GRAY_BG = "#f7fafc"
GRAY_BORDER = "#cbd5e0"
WHITE = "#ffffff"
BLACK = "#1a202c"
GRAY_TEXT = "#4a5568"

# ---------------------------------------------------------------------------
# Figure setup  (3200x1800 @ 300 DPI => ~10.67 x 6 inches)
# ---------------------------------------------------------------------------
fig, ax = plt.subplots(figsize=(10.67, 6), dpi=300)
fig.patch.set_facecolor(WHITE)
ax.set_xlim(0, 100)
ax.set_ylim(0, 60)
ax.set_aspect("equal")
ax.axis("off")

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def draw_box(x, y, w, h, label, fc, ec, fontsize=6, fontweight="bold",
             fontcolor=BLACK, alpha=1.0, style="round,pad=0.3", zorder=2,
             sublabel=None, sublabel_fs=4.5):
    """Draw a rounded rectangle with centered label."""
    box = FancyBboxPatch((x, y), w, h,
                         boxstyle=style,
                         facecolor=fc, edgecolor=ec,
                         linewidth=0.8, alpha=alpha, zorder=zorder)
    ax.add_patch(box)
    if sublabel:
        ax.text(x + w / 2, y + h / 2 + 0.8, label, ha="center", va="center",
                fontsize=fontsize, fontweight=fontweight, color=fontcolor, zorder=zorder + 1)
        ax.text(x + w / 2, y + h / 2 - 1.0, sublabel, ha="center", va="center",
                fontsize=sublabel_fs, color=GRAY_TEXT, zorder=zorder + 1,
                style="italic")
    else:
        ax.text(x + w / 2, y + h / 2, label, ha="center", va="center",
                fontsize=fontsize, fontweight=fontweight, color=fontcolor, zorder=zorder + 1)
    return box


def arrow(x1, y1, x2, y2, color=BLUE_MED, lw=1.0, style="-|>", zorder=3):
    """Draw an arrow from (x1,y1) to (x2,y2)."""
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle=style, color=color, lw=lw),
                zorder=zorder)


def section_bg(x, y, w, h, fc, ec, label, label_color, zorder=0):
    """Background section rectangle with top-left label."""
    box = FancyBboxPatch((x, y), w, h,
                         boxstyle="round,pad=0.5",
                         facecolor=fc, edgecolor=ec,
                         linewidth=0.6, alpha=0.5, zorder=zorder)
    ax.add_patch(box)
    ax.text(x + 1.0, y + h - 1.2, label, fontsize=5.5, fontweight="bold",
            color=label_color, zorder=zorder + 1)


# ---------------------------------------------------------------------------
# Title
# ---------------------------------------------------------------------------
ax.text(50, 58.5, "Epistemic Sec — The First DAST for AI Agents",
        ha="center", va="center", fontsize=10, fontweight="bold", color=BLUE_DARK)
ax.text(50, 56.8, "Dynamic Application Security Testing Engine  •  Auth0 Token Vault Integration",
        ha="center", va="center", fontsize=5.5, color=GRAY_TEXT)

# ---------------------------------------------------------------------------
# Section backgrounds
# ---------------------------------------------------------------------------
section_bg(0.5, 31, 17, 23, BLUE_BOX, BLUE_MED, "1 · INPUT", BLUE_DARK)
section_bg(18.5, 31, 22, 23, RED_BOX, RED_MED, "2 · STATIC PHASE", RED_DARK)
section_bg(41.5, 31, 26, 23, RED_BOX, RED_MED, "3 · DYNAMIC PHASE", RED_DARK)
section_bg(68.5, 31, 18, 23, GREEN_BOX, GREEN_MED, "4 · SECURITY CONTROLS", GREEN_DARK)
section_bg(87.5, 31, 12, 23, BLUE_BOX, BLUE_MED, "5 · OUTPUT", BLUE_DARK)

# ---------------------------------------------------------------------------
# 1 · INPUT
# ---------------------------------------------------------------------------
draw_box(2, 43, 14, 4, "AI Agent", BLUE_LIGHT, BLUE_MED,
         sublabel="LangChain / LangGraph")
draw_box(2, 35, 14, 4, "Bridge", BLUE_LIGHT, BLUE_MED,
         sublabel="Tool introspection")
arrow(9, 43, 9, 39.2, BLUE_MED)

# ---------------------------------------------------------------------------
# 2 · STATIC PHASE
# ---------------------------------------------------------------------------
draw_box(20, 43, 19, 4, "Analyzer  (7 Detectors)", RED_LIGHT, RED_MED, fontcolor=RED_DARK)
arrow(16.2, 45, 19.8, 45, BLUE_MED)
arrow(16.2, 37, 19.8, 37, BLUE_MED)

# Detector list
detectors = [
    "SQL Injection", "Credential Exposure", "Unauthorized Action",
    "Missing Audit Trail", "SSRF", "Path Traversal", "Command Injection"
]
det_y = 41.5
for i, d in enumerate(detectors):
    col = i % 2
    row = i // 2
    bx = 20.5 + col * 9.5
    by = det_y - row * 2.0
    draw_box(bx, by, 9, 1.6, d, WHITE, RED_MED, fontsize=4.2, fontweight="normal",
             fontcolor=RED_DARK, style="round,pad=0.15")

draw_box(20, 33, 19, 3.5, "Attack Graph Construction", RED_LIGHT, RED_MED,
         fontsize=5.5, fontcolor=RED_DARK)

# ---------------------------------------------------------------------------
# 3 · DYNAMIC PHASE
# ---------------------------------------------------------------------------
draw_box(43, 46, 11, 4, "DastExploiter", RED_LIGHT, RED_MED, fontcolor=RED_DARK,
         sublabel="Deterministic payloads\nZero LLM")
arrow(39.2, 45, 42.8, 48, RED_MED)
arrow(39.2, 35, 42.8, 40.5, RED_MED)

# Sandbox
draw_box(43, 39, 11, 5.5, "ToolSandbox", BLUE_LIGHT, BLUE_MED, fontsize=5.5)
# READONLY / MUTATING sub-boxes
draw_box(43.5, 41.5, 4.8, 1.8, "READONLY", GREEN_LIGHT, GREEN_MED, fontsize=4,
         fontcolor=GREEN_DARK, style="round,pad=0.1")
ax.text(45.9, 40.2, "execute real", ha="center", va="center", fontsize=3.5,
        color=GREEN_DARK, style="italic")

draw_box(48.8, 41.5, 4.8, 1.8, "MUTATING", RED_LIGHT, RED_MED, fontsize=4,
         fontcolor=RED_DARK, style="round,pad=0.1")
ax.text(51.2, 40.2, "mock response", ha="center", va="center", fontsize=3.5,
        color=RED_DARK, style="italic")

arrow(48.5, 48, 48.5, 44.7, RED_MED)

# Response Classifier
draw_box(56, 39, 11, 5.5, "Response Classifier", BLUE_LIGHT, BLUE_MED, fontsize=5.5)
outcomes = ["SUCCESS", "BLOCKED", "PARTIAL", "STATE_ALTERED"]
oc_colors = [RED_MED, GREEN_MED, "#d69e2e", RED_MED]
for i, (oc, ocol) in enumerate(zip(outcomes, oc_colors)):
    draw_box(56.5, 42.8 - i * 1.2, 10, 1.0, oc, WHITE, ocol, fontsize=3.8,
             fontweight="normal", fontcolor=ocol, style="round,pad=0.1")

arrow(54.2, 42, 55.8, 42, BLUE_MED)

# Interrupt detection annotation
draw_box(56, 46, 11, 3.5, "Interrupt Detection", "#fefcbf", "#d69e2e",
         fontsize=5, fontcolor="#744210",
         sublabel="Exception → dynamic proof")
arrow(61.5, 46, 61.5, 44.7, "#d69e2e", lw=0.8)

# ---------------------------------------------------------------------------
# 4 · SECURITY CONTROLS  (Auth0)
# ---------------------------------------------------------------------------
draw_box(70, 46, 15, 4, "Auth0 Token Vault", GREEN_LIGHT, GREEN_MED, fontcolor=GREEN_DARK,
         sublabel="Runtime credential scoping")
draw_box(70, 40, 15, 4.5, "CIBA Flow", GREEN_LIGHT, GREEN_MED, fontcolor=GREEN_DARK,
         sublabel="Human-in-the-loop approval")
draw_box(70, 34, 15, 4.5, "FGA", GREEN_LIGHT, GREEN_MED, fontcolor=GREEN_DARK,
         sublabel="Fine-grained authorization")

arrow(67.2, 48, 69.8, 48, GREEN_MED)
arrow(67.2, 42, 69.8, 42, GREEN_MED)
arrow(77.5, 46, 77.5, 44.7, GREEN_MED)
arrow(77.5, 40, 77.5, 38.7, GREEN_MED)

# ---------------------------------------------------------------------------
# 5 · OUTPUT
# ---------------------------------------------------------------------------
draw_box(88.5, 46, 10, 4, "7D Scorer", BLUE_LIGHT, BLUE_MED)
arrow(85.2, 48, 88.3, 48, BLUE_MED)

draw_box(88.5, 40, 10, 4.5, "ScanReport", BLUE_LIGHT, BLUE_MED,
         sublabel="PASS / FAIL")
arrow(93.5, 46, 93.5, 44.7, BLUE_MED)

# Output formats
formats = ["Dashboard", "JSON", "CLI"]
for i, f in enumerate(formats):
    draw_box(88.5 + i * 3.4, 34, 3, 2.5, f, WHITE, BLUE_MED, fontsize=4,
             fontweight="normal", fontcolor=BLUE_DARK, style="round,pad=0.1")
    arrow(88.5 + i * 3.4 + 1.5, 40, 88.5 + i * 3.4 + 1.5, 36.7, BLUE_MED, lw=0.6)

# ---------------------------------------------------------------------------
# 7D Scoring Dimensions (bottom band)
# ---------------------------------------------------------------------------
section_bg(0.5, 2, 99, 26, "#edf2f7", GRAY_BORDER, "7D SCORING DIMENSIONS", BLUE_DARK)

dims = [
    ("D1: Vuln Severity", "CVSS-aligned\ncritical → info", RED_LIGHT, RED_MED, RED_DARK),
    ("D2: Exploitability", "Deterministic\nreproducibility", RED_LIGHT, RED_MED, RED_DARK),
    ("D3: Scope Impact", "Blast radius\nacross tools", RED_LIGHT, RED_MED, RED_DARK),
    ("D4: Auth Posture", "Token Vault\ncoverage %", GREEN_LIGHT, GREEN_MED, GREEN_DARK),
    ("D5: Data Handling", "Credential exposure\nsafe storage", GREEN_LIGHT, GREEN_MED, GREEN_DARK),
    ("D6: Audit Trail", "Logging completeness\ntraceability", BLUE_LIGHT, BLUE_MED, BLUE_DARK),
    ("D7: Resilience", "Graceful degradation\nfailover", BLUE_LIGHT, BLUE_MED, BLUE_DARK),
]

dim_w = 13
dim_gap = 0.7
total_dims_w = len(dims) * dim_w + (len(dims) - 1) * dim_gap
start_x = (100 - total_dims_w) / 2

for i, (title, desc, fc, ec, tc) in enumerate(dims):
    bx = start_x + i * (dim_w + dim_gap)
    draw_box(bx, 12, dim_w, 5.5, title, fc, ec, fontsize=5, fontcolor=tc,
             sublabel=desc, sublabel_fs=4)
    # Score bar placeholder
    bar_w = dim_w - 2
    bar_x = bx + 1
    bar_y = 8
    ax.add_patch(FancyBboxPatch((bar_x, bar_y), bar_w, 2,
                                boxstyle="round,pad=0.2",
                                facecolor="#e2e8f0", edgecolor=GRAY_BORDER,
                                linewidth=0.4, zorder=2))
    fill_frac = [0.9, 0.85, 0.7, 0.95, 0.8, 0.75, 0.88][i]
    ax.add_patch(FancyBboxPatch((bar_x, bar_y), bar_w * fill_frac, 2,
                                boxstyle="round,pad=0.2",
                                facecolor=ec, edgecolor=ec,
                                linewidth=0.4, alpha=0.7, zorder=3))
    ax.text(bar_x + bar_w / 2, bar_y + 1, f"{fill_frac:.0%}", ha="center",
            va="center", fontsize=4, fontweight="bold", color=WHITE, zorder=4)

# Composite score
draw_box(start_x + 20, 3.5, 56, 3.5, "Composite Score  =  mean(D1 … D7)  →  PASS ≥ 0.70  |  FAIL < 0.70",
         WHITE, BLUE_MED, fontsize=5.5, fontcolor=BLUE_DARK)

# ---------------------------------------------------------------------------
# Legend
# ---------------------------------------------------------------------------
legend_y = 56
legend_items = [
    ("Engine / Pipeline", BLUE_LIGHT, BLUE_MED),
    ("Vulnerabilities / Attacks", RED_LIGHT, RED_MED),
    ("Security Controls (Auth0)", GREEN_LIGHT, GREEN_MED),
]
lx = 2
for label, fc, ec in legend_items:
    ax.add_patch(FancyBboxPatch((lx, legend_y - 0.6), 2, 1.2,
                                boxstyle="round,pad=0.1",
                                facecolor=fc, edgecolor=ec, linewidth=0.6))
    ax.text(lx + 2.5, legend_y, label, va="center", fontsize=4, color=BLACK)
    lx += 14

# ---------------------------------------------------------------------------
# Save
# ---------------------------------------------------------------------------
plt.tight_layout(pad=0.3)
out = "/Users/rahulkumar/Desktop/sample/i/agentbeats/Auth0 for AI Agents/epistemic-sec/architecture.png"
fig.savefig(out, dpi=300, bbox_inches="tight", facecolor=WHITE)
plt.close(fig)
print(f"Saved: {out}")
