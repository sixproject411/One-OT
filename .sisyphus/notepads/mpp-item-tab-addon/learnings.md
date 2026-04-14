Added centralized MPP item addon contract constants in production-flow config, plus a small local helper for source ordering/labels. Kept RP/RP Awal/LHP contracts untouched and avoided wiring UI behavior yet.

Task 2: added `model/presets/mpp-item-derivation.ts` to derive MPP items from persisted MPP pivot AoA rows (row 3+, LINE col 0, ITEM col 1) using normalized `line + item` semantics instead of source `ITEM NO`. Synthetic `itemNo` is stable per source via `MPP-<SOURCE>-<LINE>-<HASH>` so MPP Rencana and MPP Real remain independently identifiable.

Task 2: added `data/mpp-items-firestore.ts` with separate collections `productionFlowMppRencanaItems` and `productionFlowMppRealItems`, month-scoped docs plus `latest`, and metadata carrying `sourceKey`, `sourceLabel`, `sheetName`, `itemCount`, and `identityMode: normalized-line-item` for later visibility checks. `item-database-tab.tsx` sync now persists/deletes both MPP item sources without changing RP/RP Awal/LHP derivation behavior.

Task 2 verification: LSP diagnostics clean on changed files; targeted eslint passed for `item-database-tab.tsx`, `mpp-preset.ts`, `mpp-rencana-firestore.ts`, `mpp-real-firestore.ts`, `mpp-items-firestore.ts`, and `mpp-item-derivation.ts`; full `npx tsc --noEmit && pnpm build` passed after loosening MPP save payload metadata inputs to default missing `weekMode`/`customEndDays` in the existing MPP Firestore save boundary.
Task 3: added `data/mpp-item-mapping-firestore.ts` as a separate month-scoped MPP-to-MasterItem mapping store. The new collection is `productionFlowMppItemMappings`, records explicit `sourceKey` (`rencana`/`real`) plus `lineCode`, MPP item identity, and target master item identity, and exposes CRUD/list/subscribe helpers without touching RP/LHP mapping schemas.

Task 4: wired `ItemDatabaseTab` to expose an optional MPP section in "Daftar Item". Added state for `mppRencanaItems` and `mppRealItems`, subscribed them by active month. Computed available sources and rendered a local source switch when both sources exist; collapses to just data display when only one source exists. Extracted `ItemPresetCard` with empty match keys for now to fulfill Task 4 without bleeding into full UI/Mapping implementation.
- **MPP UI Component Split**: We separated MPP's list view into its own component `MppItemCard.tsx` instead of reusing `ItemPresetCard`. This avoids conflating "ITEM NO" fields—which MPP items don't genuinely have—with RP/LHP fields, maintaining proper semantic labels ("NAMA PRODUK", "LINE") per Task 5 requirements.
- **Empty States**: MPP empty states leverage the metadata (`meta.sourceLabel`) to provide context-aware messages (e.g. "Tidak ada data item MPP Rencana tersimpan").

Task 6: added `ui/components/item-database/mpp-mapping-editor.tsx` as a separate MPP-only mapping surface that subscribes through `mpp-item-mapping-firestore.ts`, filters both MPP items and active Master Items by one selected LINE, and keys mapped/unmapped status by normalized `lineCode + itemNo` so source switching in `item-database-tab.tsx` stays local and RP/RP Awal/LHP mapping semantics remain untouched.

Task 7: added `ui/components/item-database/mpp-item-graph-tab.tsx` as a separate MPP visualization path instead of widening `ItemGraphTab` source enums. The new graph subscribes to `productionFlowMppItemMappings` by active source, resolves Master Item nodes from the master-item store, and mirrors the existing graph UX with LINE filter, source visibility toggles, mapped-only filtering, search, and relation detail while keeping RP/RP Awal/LHP visualization untouched.

 Task 7 lint note: the repo enforces `react-hooks/set-state-in-effect`, so the MPP graph uses derived `effectiveSelectedLine` / `effectiveSelectedNodeId` and a keyed mapping snapshot instead of effect-driven resets. That keeps source switching reactive without introducing lint-only state sync code.

Task 8: targeted ESLint passed for the full MPP addon surface (`item-database-tab`, MPP contract/card/editor/graph/storage/derivation, plus RP guard editor/graph files), and LSP diagnostics were clean on the evidence-backed TS/TSX files. Static review confirmed `item-database-tab.tsx` hides the MPP section until persisted MPP item docs exist, forwards one `activeMppSource` into the MPP list/mapping/graph, and keeps RP/RP Awal/LHP `MappingEditor` + `ItemGraphTab` mounted on their original contracts while MPP mapping stays isolated in `productionFlowMppItemMappings` targeting Master Item.

Task 9 (Fix Pass): Enforced MPP addon visibility from non-empty persisted docs instead of mere document presence, reverted scope creep in the destructive 'Hapus Semua Item' flow back to RP/RP Awal/LHP only, and eliminated local MppItemSourceKey drift by importing the centralized type from config.

Task 10 (Final Fix Pass F2): Enhanced MPP addon lifecycle and guards. 
- Delete-all now properly checks both legacy `scopedMappings` and the new `scopedMppMappings` before allowing deletion, preventing silent orphans.
- Explicit stale-doc policy: sync now clears month-scoped MPP item docs via `deleteMpp[Rencana/Real]ItemsByMonth` when source payload is missing OR when derivation yields zero items, ensuring UI truthfulness with pivot state.

Task 11 (Final Fix Pass UX): Updated delete-all CTA and toast messages to explicitly state 'Hapus Item RP & LHP' instead of 'Semua Item', clarifying that MPP data is excluded from manual destructive deletion flows while accurately representing the preserved RP/LHP behavior.
