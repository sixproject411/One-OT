# AGENTS.md — Production Flow Subtree

See /AGENTS.md for repo-wide rules and verification commands. This file only adds production-flow-specific guidance.

## Scope
Guidelines for all code and config in `features/production-flow/`. Focus: performance, config, and business logic guardrails for production-flow tables, input, and Excel/OEE workflows.

---

## Do / Don’t

**Do:**
- Centralize all input config in `input/config.ts` — never hardcode magic values in UI or logic
- Use marker/alias definitions from config for all Excel parsing (see `markers.*` and `aliases`)
- Unmount inactive tabs; remove listeners/subscriptions when not needed
- Debounce autosave and jump input actions
- Keep export-only logic (workbook/worksheet/blob creation) out of render path — only run during explicit export
- Split large parent components into focused panels with minimal props/state
- Cache heavy transforms/aggregates; share analytics models where possible
- Always verify output (table, subtotal, chart, pareto) before/after any optimization — numbers must match
- For OEE compare: update macro paths/constants if filenames or sheet names change

**Don’t:**
- Don’t change business logic or output shape during performance work — logic must remain identical
- Don’t keep hidden/inactive tabs mounted or subscribed
- Don’t trigger autosave or config writes on every keystroke (debounce required)
- Don’t perform heavy Excel/export work during UI render
- Don’t duplicate selector/transform logic across chart/pareto/summary — share preprocessing
- Don’t mix transient UI state with large derived data in the same component

---

## Input Config Rules
- All input tab defaults and marker/alias rules live in `input/config.ts` (`DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG`)
- When adding new markers or presets, update both `primary` and `aliases` for robust parsing
- Use helpers: `markerMatches`, `normalizeMarkerValue`, `resolveUploadPolicy`, `hasMonthlyDataRows`

---

## OEE/Excel Compare Rules
- Macro compare workflow: keep `OEE-Pivot.xlsm`, Entry, and Reports files together
- Update macro paths/constants if filenames or sheet names change
- Key compare: `Tanggal + Line + Shift + Regu` (see OEE README)
- Tolerances and auto-matching logic must not be changed without explicit review

---

## Performance Pitfalls
- Never leave heavy listeners or subscriptions running in background tabs
- Don’t build or parse large workbooks/exports in render path
- Avoid full-table scans in auto-fit or analytics helpers; prefer sampling or manual triggers
- Memoize/collapse transform chains; avoid repeated passes over the same data

---

## Verification
- Always compare table/chart/pareto output before and after changes
- Use audit checklist in `PERFORMANCE-BEST-PRACTICE-AUDIT.md` for major refactors
