# Task 5 Report: APAR Mobile Route, Overview, And History

## RED/GREEN

- RED: Added `features/apar-management/model/overview.test.ts` for six overview KPIs, overdue ordering, and N.OK event selection. Ran `pnpm tsx --test features/apar-management/model/overview.test.ts`; it failed because `model/overview` did not exist.
- GREEN: Added `deriveAparOverview` in `features/apar-management/model/overview.ts`. Re-ran test; passed.

## Files

- Added `app/apar/[aparId]/page.tsx`, `loading.tsx`, `error.tsx`, and `not-found.tsx`.
- Added authenticated mobile `AparPublicClient`, reused inspection, report, and relocation dialogs, and used three full-width `min-h-14` actions.
- Added `OverviewTab` with asset/finding/event subscriptions and derived six KPIs, overdue ordering, and recent N.OK events.
- Added `InspectionHistoryTab` with local date, APAR ID, area, result, and type filters. Event display is read-only with actor, time, area/location snapshot, and payload summary.
- Added `getAparAsset(projectId, aparId)` and wired dashboard Overview/Riwayat tabs.
- Added pure overview derivation regression test.

## Verification

- `pnpm tsx --test features/apar-management/model/overview.test.ts` passed after GREEN.
- `pnpm lint` passed.
- `pnpm tsx --test features/apar-management/model/apar-rules.test.ts features/apar-management/model/overview.test.ts` passed: 9 tests.
- `npx tsc --noEmit` passed.
- `pnpm build` passed. Build registers dynamic `/apar/[aparId]` route.
- Browser smoke at `/apar/APAR-999`: friendly APAR 404 rendered, no console errors.
- Browser smoke at 320px: page `scrollWidth` and `clientWidth` both 320, no horizontal overflow.

## Commit

- `feat(apar): add mobile field route and monitoring`

## Blockers

- No authenticated browser session or seeded `APAR-001` available. Could not execute signed-in field workflow, return-path, or live Firestore history verification. Static/build checks and unauthenticated 404 route smoke completed.
