# UI Protocol

This document defines the shared UI contract across route pages. It is the reference for new feature work and AI-assisted generation.

## Core Primitives

- `AppShell`: route-level layout wrapper and max-width container.
- `PageHeader`: top bar with back navigation, title/subtitle, and optional actions.
- `SectionCard`: standardized content frame with title/description + body.
- `MetricTile`: compact metric/value tile for high-signal summaries.
- `SelectorSheet` / `SelectorShell`: modal selector shell with toolbar/search/footer zones.
- `StickyActionBar`: persistent save/apply action bar with mobile safe-area support.

## Usage Rules

- Route files (`app/*/page.tsx`) orchestrate data and compose primitives only.
- Feature components own section behavior and content, not route framing.
- New section blocks default to `SectionCard` unless there is a clear usability reason not to.
- Selector experiences use `SelectorShell` (or equivalent wrapper) for consistent interaction.
- Dense lists default to compact cards/chips with progressive disclosure for advanced controls.

## Style Ownership

- Global tokens live in `app/globals.css`.
- Primitive components own shared spacing, elevation, and interaction states.
- Feature/page code can adjust copy and data presentation, not one-off shell styling.

## Navigation Pattern

- Settings links preserve route context via `returnTo`.
- Section-level settings links include `section=<key>` for direct scroll/highlight.
- Settings resolves `returnTo` via safe-path checks and always provides deterministic back behavior.

## App Layout Recipes

These recipes are mandatory defaults for new UI in each app.

### Daily Recipe

- Header: date context + calendar action + global settings.
- Main layout:
  - Desktop: two columns, `Core/Intake/Oura` left and `Mind/Context` right.
  - Mobile: single column, top date controls, sections in priority order.
- Sections:
  - `Core`: weight, supplements, sleep source/total, lightweight sliders.
  - `Mind`: mood/thoughts/symptoms selector entry points.
  - `Context`: events + locations.
  - `Intake`: optional calorie/protein fields (when enabled).
  - `Oura`: collapsible diagnostics panel.
- Selector rules:
  - Sticky compact summary/search controls.
  - Cards stay minimal; avoid multi-line helper copy.
  - Priority/primary states are represented with chips and numeric badges.
- Actions:
  - Sticky save bar near bottom.
  - Auto-save cues are brief and non-blocking.

### Fitness Recipe

- Header: date/week context + calendar prominence on desktop + settings.
- Main layout:
  - Desktop: calendar + session pane side-by-side.
  - Mobile: session-first with collapsible calendar.
- Session surface:
  - Distinct presentation for `training`, `active_recovery`, `full_rest`, `spa_recovery`, `legacy_tag`.
  - Exercise rows are compact by default; detailed inputs open progressively.
- Routine management:
  - Version and day metadata are visible but not dominant.
  - Editing surfaces use sheets/drawers to avoid long in-page forms.
- Actions:
  - Fast logging controls near thumb zone on mobile.
  - Section settings shortcuts available from header and key surfaces.
- Pattern archive:
  - Archived “expandable day cards” interaction is documented in `docs/ui-pattern-archive.md` for future reuse.

### Data Recipe

- Header: date range / scope controls + settings.
- Main layout:
  - Desktop: information-dense, grouped sections.
  - Mobile: compact stack with reduced chrome and clear section separation.
- Architecture:
  - Fetch layer -> metric layer -> chart registry -> render components.
  - Each chart registered with id, dependencies, defaults, and description.
- Chart behavior:
  - Respect user visibility/order preferences.
  - Null-day handling and trend semantics are consistent across charts.
  - Avoid low-signal charts unless explicitly enabled.

### Home Recipe

- Header: brand + primary quick actions + settings.
- First screen:
  - `Today triage` block (completion, missing essentials, direct links).
  - `Sync status` block (Oura freshness + automation health).
- Module navigation:
  - Continue/resume shortcuts first.
  - Secondary modules de-emphasized until triage essentials are clear.
- Visual behavior:
  - Minimal copy density.
  - Soft, premium surfaces with restrained motion and clear hierarchy.

## AI Guardrails

- Prefer existing primitives and recipes before inventing new structural patterns.
- Do not duplicate section-level logic already handled by shared components.
- Keep helper text sparse; favor clear labels and state chips.
- Preserve deep-link and return-context behavior when adding settings entry points.
