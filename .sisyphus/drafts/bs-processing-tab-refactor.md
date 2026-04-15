# Draft: BS Processing Tab Refactor

## Requirements (confirmed)
- Refactor `features/production-flow/ui/components/bs-processing-tab.tsx` because it is too large (`7073` lines).
- Split it into multiple files, ideally each `< 1000` lines.
- Preserve UI exactly.
- Preserve logic exactly.
- Preserve behavior exactly.

## Technical Decisions
- Planning target is a pure structural refactor only; no product/UI/business-logic changes are allowed.
- Production-flow guardrails apply: split large parent components into focused panels with minimal props/state, and verify table/chart/pareto output before and after changes.
- Recommended decomposition pattern is to mirror existing repo conventions: thin `*-tab.tsx` shell, extracted `hooks/use-*-core.ts(x)`, sibling `*-helpers.ts(x)` / `*-dialogs.tsx` / section components, and keep heavy processing in `ui/lib/*` modules.
- Verification baseline available in repo is `pnpm lint` + `npx tsc --noEmit` + `pnpm build` + manual browser QA on `/projects/production-flow` using the subtree audit checklist.

## Research Findings
- `features/production-flow/AGENTS.md`: refactors in this subtree must not change business logic or output shape; inactive tabs should unmount; heavy transforms should stay out of render paths; audit checklist exists in `features/production-flow/PERFORMANCE-BEST-PRACTICE-AUDIT.md`.
- Root `AGENTS.md`: no automated test runner is configured repo-wide; default verification order is `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, then manual browser validation via `pnpm dev`.
- `features/production-flow/ui/components/bs-processing-tab.tsx` has a single top-level export `BsProcessingTab` plus two giant internal stateful panels: `BsProcessingPerGramasiPanel` (~1765-2780) and `BsProcessingPanel` (~3461+), with additional internal subcomponents and many pure helpers earlier in the file.
- Existing refactor patterns nearby: `daily-report/ui/daily-report-tab.tsx` + `hooks/use-daily-report-tab-core.tsx`, `ui/components/master-mesin-tab.tsx` + `master-mesin-tab-helpers.tsx` + `master-mesin-tab-dialogs.tsx`, and `ui/components/item-database/*` as a folderized complex-feature decomposition model.
- Existing data-flow risk points inside `bs-processing-tab.tsx`: snapshot-key gating, debounced Firestore save guards, JSON-signature dedupe, positional row/column assumptions in per-gramasi transforms, and exact label-based styling/export rules.
- Runtime entrypoint is `app/(dashboard)/projects/[id]/page.tsx` -> `features/production-flow/ui/dashboard.tsx` -> `BsProcessingTab`; manual QA can target `/projects/production-flow`.

## Open Questions
- Exact extraction boundaries inside `bs-processing-tab.tsx`.
- Whether the user wants an absolute hard cap of `<1000` lines per file or a best-effort target with one or two unavoidable exceptions.
- Preferred test strategy for this pure refactor given no existing automated tests.

## Scope Boundaries
- INCLUDE: extracting internal sections/helpers/types/hooks from `bs-processing-tab.tsx`, updating imports/exports/wiring as needed, preserving behavior.
- EXCLUDE: UI redesign, business-logic changes, feature additions, data-shape changes, unrelated cleanup.
