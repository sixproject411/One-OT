## Notepad Learnings

- Added named column constants (COL_LINE, COL_RP_AWAL_NO, COL_RP_AWAL_NAME, COL_RP_UPDATE_NO, COL_RP_UPDATE_NAME, COL_LHP_NO, COL_LHP_NAME, DATA_START_INDEX) to align cluster builder with horizontal row shape
- Implemented and exported normalizeItemNo helper to normalize item numbers for upcoming mapping lookup fixes. Behavior: trims, replaces NBSP, normalizes dash variants to '-', collapses spaces, uppercases, and treats placeholders like "-", "—", "null", "undefined" as empty string
- Replaced index-coupled `dataRows[index]` association in `plan-vs-actual-cluster-builder.ts` with stable lookup maps keyed by normalized item numbers; RP rows are indexed from both `COL_RP_AWAL_NO` and `COL_RP_UPDATE_NO`, while LHP rows are indexed from `COL_LHP_NO`
- Cluster row resolution now prefers `mapping.rpItemNo` via normalized RP lookup and falls back to `mapping.lhpItemNo` via normalized LHP lookup, preserving the existing row shape and downstream aggregation logic
- Verification for Task 2: `lsp_diagnostics` reported zero issues for `features/production-flow/data/plan-vs-actual-cluster-builder.ts`, and `pnpm eslint features/production-flow/data/plan-vs-actual-cluster-builder.ts` passed
- Adjusted `setRowLookupEntry` so normalized item-number duplicates now use last-seen-wins overwrite while keeping the existing RP-first then LHP fallback lookup flow unchanged
 - Added runtime warnings for duplicate normalized item numbers during lookup population (logs previous and new row line when available). Behavior preserved: last-seen-wins.
 - Added runtime warnings for unmatched mappings during cluster group resolution; logs mapping id and raw rp/lhp item numbers plus normalized keys for easier debugging
- Added fixture file `features/production-flow/data/__fixtures__/cluster-mapping-sample.json` and executable TS test `features/production-flow/data/plan-vs-actual-cluster-builder.test.ts` to validate cluster lookup semantics without introducing a test framework
- New targeted assertions verify RP-only, LHP-only, RP-priority-over-LHP fallback, unmatched mapping returns `null` with warning path, duplicate normalized key last-seen-wins, and `normalizeItemNo` placeholder/dash/NBSP normalization behavior
- Verified execution path with `pnpm tsx features/production-flow/data/plan-vs-actual-cluster-builder.test.ts` (PASS)
Verification run: 2026-04-17T00:08:33Z
Commands run: pnpm lint, npx tsc --noEmit, pnpm build, pnpm tsx features/production-flow/data/plan-vs-actual-cluster-builder.test.ts, node scripts/check-pva-cluster.js
pnpm lint: completed (no errors)
npx tsc --noEmit: completed (no errors)
pnpm build: succeeded (Next build compiled)
Targeted test: plan-vs-actual-cluster-builder.test.ts: PASS
Regression check: Cluster 'TANGO 7000 LS' (line 09) -> mapping.rpAwalItemNos = [7079-TWR100] (has data) but CSV row shows Awal='—' and Awal ITEM='(Tanpa pasangan)'. Detected regression.
Verification run (fix pass): 2026-04-17T00:38:40Z
Fixed: replaced CommonJS script with TypeScript ESM script at scripts/check-pva-cluster.ts to satisfy ESLint
Commands run: pnpm lint, npx tsc --noEmit, pnpm build, pnpm tsx features/production-flow/data/plan-vs-actual-cluster-builder.test.ts, pnpm tsx scripts/check-pva-cluster.ts
pnpm lint: passed after TypeScript script fix
npx tsc --noEmit: passed
pnpm build: passed
Targeted test: plan-vs-actual-cluster-builder.test.ts: PASS
Regression check: Cluster 'TANGO 7000 LS' (line 09) -> mapping.rpAwalItemNos = [7079-TWR100] (has data) but CSV row shows Awal='—' and Awal ITEM='(Tanpa pasangan)'. Detected regression (script exited non-zero).
Fix applied: 2026-04-17T01:10:42Z
Root cause: builder only inspected mapping.rpItemNo and mapping.lhpItemNo. Many mappings include rpAwalItemNos (array) while rpAwalItemNo field was empty, so Awal rows were not matched. Fixed by preferring rpAwal (rpAwalItemNo or first rpAwalItemNos entry), then rpItemNo, then lhpItemNo.
Files changed: features/production-flow/data/plan-vs-actual-cluster-builder.ts (prefer rpAwal, fallback to rpItemNo and lhp), scripts/check-pva-cluster.ts (builder-based verification)
Verification: pnpm lint, npx tsc --noEmit, pnpm tsx features/production-flow/data/plan-vs-actual-cluster-builder.test.ts, pnpm tsx scripts/check-pva-cluster.ts - all passed; regression script printed OK and exited 0
