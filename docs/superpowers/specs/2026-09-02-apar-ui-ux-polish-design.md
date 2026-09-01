# APAR UI/UX Polish Design

**Status:** Approved in discussion. Ready for implementation.

## Goal

Make APAR Management safe and fast for field use at 320px through desktop without changing its Firestore model, routes, QR identity, or MVP scope.

## Constraints

- Keep Next.js 16, React 19, Tailwind v4, Shadcn new-york, Firebase client SDK, and `pnpm`.
- Keep `firebase/*.rules`, `firebase/firestore.indexes.json`, migrations, seeds, Storage, photos, and in-web scanner unchanged.
- Keep mixed Indonesian and existing English operational labels. Do not translate every label.
- Keep `/apar/[aparId]` route, `ProtectedRoute`, `runTransaction` flows, canonical QR URL, error correction `Q`, four-module margin, and active-only bulk print.
- Do not add dependencies or replace Dialog with Drawer.
- User approved editable area and location in inspection and report forms. Existing asset area and location remain defaults.
- Status changes need an explicit Shadcn `AlertDialog` with `Ya, simpan` and `Batal`; typed confirmation is not required.

## Field Interaction Standard

All primary actions, compact actions, dialog-footer actions, tabs, radio choices, and checkbox choices expose at least a 44px visible or coarse-pointer hit target. Public field-route actions remain 56px.

Controls preserve keyboard focus and visible text labels. Color never carries a safety state alone: status and compliance retain text. Long area, location, category, note, and serial values wrap without creating horizontal scroll.

## Component Design

### Dashboard, Master, Overview, History, Findings

- Dashboard tabs remain four wrapped tabs but use 44px targets.
- Master keeps desktop table and mobile cards. Desktop table gains horizontal scrolling within its card only. Active bulk selections persist when a search or filter hides them, and only inactive/deleted assets are pruned. Search receives an accessible label.
- Asset status and compliance use shared semantic badge mappings: active/OK uses emerald, inactive/due uses amber, retired/unknown uses slate, overdue/N.OK uses rose or destructive text. Existing English status labels stay intact.
- Overview and history display skeletons while subscriptions load. Subscription errors render an inline retry state instead of only calling `console.error`.
- History adds result count and a reset-filter action. Finding cards key from Firestore finding document ID, not source event ID.

### Inspection And Report Forms

- Both forms show editable `area` and `location` controls directly below their asset context. Defaults come from current asset values.
- Inspection retrieves its active interval config using submitted `values.area`, so event location, area policy, next due date, and asset summary agree.
- Checklist radios and report category checkboxes become full-row labelled targets. Each inspection radio ID uses a component-unique prefix.
- N.OK description and optional text fields show a `current/1000` counter. Form dialogs prevent outside dismiss only during submission.

### Detail, Relocation, And QR

- Detail sheet stacks definitions at mobile width and restores two columns from `sm`; all values wrap. Its primary workflow buttons are 44px.
- Status selection opens confirmation before `updateAparAssetStatus`; cancel retains selection without write. Relocation closes itself after success.
- QR preview remains SVG at 220px maximum but scales down inside narrow containers. Download and blocked-print paths both give toast feedback.
- QR print HTML keeps one document and 30-label yielding, but extracts one shared HTML template to prevent CSS drift.

## Error And Loading Behavior

- Each subscription state owns `loading`, `error`, and retry token/state. Retry resubscribes without reloading the page.
- Skeleton dimensions match final KPI cards and activity rows to avoid layout shift.
- Raw subscription errors remain in `console.error` for diagnostics, but UI shows concise Indonesian recovery text. Existing route-level error boundaries remain unchanged.

## Testing And Verification

- Add focused Node tests for pure helpers introduced for badge/compliance or QR template behavior. Preserve existing APAR rule, overview, and public-route tests.
- Run `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, and APAR test files with `pnpm tsx --test`.
- Manual QA at 320px and 375px: no horizontal scroll, all field controls at least 44px, keyboard tab/focus works, long text wraps, filters reset correctly, status cancel writes nothing, inspection with changed area updates due date from that area, QR download/blocked popup gives feedback.

## Out Of Scope

- Offline persistence, camera scanner, photos, area-config UI, rules hardening, Firebase index changes, QR payload changes, and visual redesign of global dashboard shell.
