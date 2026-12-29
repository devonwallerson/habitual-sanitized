# UI Pattern Archive

This document stores intentionally retired UI interaction patterns that we may want to reuse later.

## Fitness Pattern: Expandable Day Cards (Archived)

Status: archived reference (kept for future reuse)

### Why it was liked

- Strong visual affordance for each training day as its own card.
- Clear open/close state with animated chevron.
- Felt lively because sections expanded inline with motion.

### Core interaction shape

- One card per day.
- Tap card header to expand details inline.
- Chevron rotates on open.
- Logged days get accent border/glow.
- Lift rows inside card can expand independently.

### Visual cues used

- Card shell: `rounded-lg border shadow-sm`
- Logged emphasis: magenta border + soft glow
- Open indicator: `ChevronDown` with `transition-transform` and `rotate-180`
- Type chips: Lift / Recovery / Rest (+ Sauna when present)

### Reuse note

If we reintroduce this pattern, use it in places where:

- we want a narrative “scan down the day” experience
- users are browsing multiple day blocks before editing
- mobile vertical space cost is acceptable

Prefer current selector-driven model when speed and low-scroll editing are the priority.
