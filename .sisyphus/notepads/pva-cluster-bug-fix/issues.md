## Notepad Issues

- No new implementation blockers in Task 2; stable item-number lookup replaced the order-dependent row mapping without requiring schema changes or extra logging
- No blockers in the scope correction pass; lookup policy was narrowed to last-seen-wins for duplicate normalized item numbers, with no logging added
 - Added logging for duplicates and unmatched mappings to aid debugging; verify logs do not flood console in normal operation and consider toggling verbosity if necessary
- `lsp_diagnostics` for JSON fixture could not run due to missing local Biome LSP server (`biome` command not installed); TS test file diagnostics returned clean
- Runtime duplicate-key warnings appear during targeted test execution by design and align with current implementation semantics
Issue recorded: 2026-04-17T00:08:39Z
Regression: mapping has rpAwalItemNos but CSV shows (Tanpa pasangan) for TANGO 7000 LS line 09
Files inspected: features/production-flow/output/mapping-group-cluster-2026-04.json (group jdWnSaryZhHq9mlkhKID), features/production-flow/output/plan-vs-actual-cluster.csv (line 4)
Repro steps: run node scripts/check-pva-cluster.js to reproduce assertion (exit code 1)
Issue recorded (fix pass): 2026-04-17T00:38:46Z
Lint blocker resolved by replacing scripts/check-pva-cluster.js with scripts/check-pva-cluster.ts (ESM + typed)
Regression still reproduces: mapping has rpAwalItemNos but CSV shows (Tanpa pasangan) for TANGO 7000 LS line 09
Issue updated: 2026-04-17T01:10:49Z
Regression fixed: builder now checks mapping.rpAwalItemNo or mapping.rpAwalItemNos[0] before rpItemNo and lhpItemNo, resolving Awal for TANGO 7000 LS line 09
