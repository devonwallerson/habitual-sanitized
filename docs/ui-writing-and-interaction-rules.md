# UI Writing And Interaction Rules

## Copy

- Keep labels short and specific.
- Use action-oriented button text (`Save`, `Refresh`, `Connect`) over vague text.
- Show concise fallback and error states.

## Interaction

- Prefer immediate feedback for toggles and async actions.
- Use optimistic updates only when rollback behavior is defined.
- Surface non-blocking issues inline; reserve hard stops for data integrity constraints.

## Header Behavior

- Every major route uses `PageHeader`.
- Back action should be predictable and route-aware.
- Settings access should preserve `returnTo` context.

## Mobile Behavior

- Keep primary actions reachable with `StickyActionBar` when forms exceed viewport.
- Respect safe-area spacing for bottom controls.
- Avoid full-width one-off spacing systems; use shell and card spacing defaults.
