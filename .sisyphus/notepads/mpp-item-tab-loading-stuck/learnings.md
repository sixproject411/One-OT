- `item-database-tab.tsx` now tracks MPP mapping subscription lifecycle explicitly with `{ key, status, mappings, error }` so the listener can settle into `ready` or `error` instead of staying in an unresolved loading state.
- `subscribeMppItemMappings(...)` error callback must stamp the active snapshot key and set an error status; otherwise the shared gate (`mppMappingsLoading`) can remain true forever.
- Error states should not be treated as trusted empty mappings for delete safety; keep downstream guards tied to lifecycle status, not just array length.

- In `item-database-tab.tsx`, removing `mppMappingsLoading` from the global `isLoading` state decouples the MPP Mapping addon failure (or slow load) from the core RP/RP Awal/LHP rendering flow.
- Defensive programming requires double-checking the disabled state inside the actual deletion handler (`handleDeleteAllItemsByMonth`) for `mppMappingsErrored || mppMappingsLoading` because array length checks (`scopedMppMappings.length > 0`) will pass incorrectly if the array is empty due to a load failure.

- Task 3 verification is lint-only: `pnpm lint "features/production-flow/ui/components/item-database-tab.tsx" "features/production-flow/data/mpp-item-mapping-firestore.ts"` passed with no ESLint errors, and no product-code edits were needed for this evidence pass.
- F3 was rejected only because the evidence text understated `features/production-flow/data/mpp-item-mapping-firestore.ts`; it now states that module has broader helpers while keeping the scope centered on `features/production-flow/ui/components/item-database-tab.tsx`.
