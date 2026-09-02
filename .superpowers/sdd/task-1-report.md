# Task 1 Report — Fix Coba lagi to trigger camera prompt in same gesture

## Status
DONE — base c964cb6

## Changed Files
- `features/apar-management/ui/apar-scanner.tsx:68-77` — add `onMountStart?: (fn: () => Promise<void>) => void` prop alongside `onMountStop`, keep `startCamera` `useCallback` deps `[onScanned, onError]`, add `React.useEffect(() => { onMountStart?.(startCamera) }, [onMountStart, startCamera])` after startCamera definition
- `features/apar-management/ui/apar-scanner-dialog.tsx:28,85-98,116-118` — add `scannerStartRef`, add `onMountStart={(fn)=>scannerStartRef.current=fn}`, replace Coba lagi `onClick` to `await getCameraPermissionState()` → `setPerm(s)` → if `s !== "denied"` `setShowDenied(false)` + `await scannerStartRef.current?.()` else `setShowDenied(true)` activation-preserving same gesture; keep `perm !== 'granted' && !showDenied` (66) and `showDenied || perm === 'denied'` (76) + `handleError` `diblokir` → `showDenied`
- `features/apar-management/ui/coba-lagi.test.ts:1-15` — new node:test `calls start after prompt` verifies query prompt then start called in same handler (RED → GREEN harness)

Unchanged per Global Constraints: `firebase/firestore.rules:6 allow read, write: if true`, `firebase/database.rules.json`, `firebase/storage.rules`, `firestore.indexes.json` (no deploy), QR canonical `buildAparQrUrl` unchanged, `qrcode.react` generation unchanged

## RED Evidence
Command:
```bash
pnpm tsx --test features/apar-management/ui/coba-lagi.test.ts
```
With old handler bug (`if (s !== "denied") {} // no start`) asserting `startCalls===1`:
```
▶ Coba lagi reprompt
  ✖ calls start after prompt (RED: old handler bug) (3.16ms)
✖ Coba lagi reprompt (4.39ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
✖ failing tests:
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  0 !== 1
      at TestContext.<anonymous> (features/apar-management/ui/coba-lagi.test.ts:16:12)
```

## GREEN Evidence
Command:
```bash
pnpm tsx --test features/apar-management/ui/coba-lagi.test.ts
```
After fix handler (`if (s !== "denied") await startCamera()`):
```
▶ Coba lagi reprompt
  ✔ calls start after prompt (1.12ms)
✔ Coba lagi reprompt (2.16ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

Combined suite:
```bash
pnpm tsx --test features/apar-management/ui/coba-lagi.test.ts features/apar-management/ui/scanner-error.test.ts features/apar-management/ui/scanner-permission.test.ts features/apar-management/lib/parse-scanned.test.ts
```
```
▶ parseScannedAparId
  ✔ parses canonical URL (1.98ms)
  ✔ parses plain id case-insensitive (0.30ms)
  ✔ returns null invalid (0.46ms)
✔ parseScannedAparId (3.97ms)
▶ Coba lagi reprompt
  ✔ calls start after prompt (1.51ms)
✔ Coba lagi reprompt (2.96ms)
▶ getScannerErrorMessage
  ✔ maps NotAllowedError (1.37ms)
  ✔ maps SecurityError (0.20ms)
  ✔ maps Overconstrained with constraint (0.17ms)
  ✔ maps string error (0.39ms)
  ✔ maps insecure string (0.26ms)
✔ getScannerErrorMessage (4.03ms)
▶ getCameraPermissionState
  ✔ returns denied when query denied (1.54ms)
  ✔ returns prompt when query prompt (0.46ms)
  ✔ returns unsupported when no permissions (0.50ms)
✔ getCameraPermissionState (4.05ms)
ℹ tests 12
ℹ suites 4
ℹ pass 12
ℹ fail 0
```

## Verification
```bash
pnpm tsx --test features/apar-management/ui/coba-lagi.test.ts features/apar-management/ui/scanner-error.test.ts features/apar-management/ui/scanner-permission.test.ts features/apar-management/lib/parse-scanned.test.ts  # PASS 12/12
pnpm lint                                                                                 # PASS (no output)
npx tsc --noEmit                                                                        # PASS (no output) — fixed initial TS2367 by widening mock to Promise<"prompt"|"denied"|...>
pnpm build                                                                              # PASS 19/19
```
Build:
```
✓ Compiled successfully in 36.5s
✓ Generating static pages using 11 workers (19/19) in 1587.0ms
Route (app)
┌ ○ /
├ ƒ /apar/[aparId]
├ ƒ /api/chat
├ ○ /projects
├ ƒ /projects/[id]
...
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
Lint: 0 errors, no `any` new.
TSC: initially `TS2367 This comparison appears unintentional because the types '"prompt"' and '"denied"' have no overlap` when mock `() => "prompt" as const` — fixed to `async (): Promise<"prompt"|"denied"|"granted"|"unsupported"> => "prompt"` to widen union.
Build: 19/19 includes `ƒ /apar/[aparId]` per expected.

## Commit
```
fix(apar): coba lagi triggers camera prompt via start ref

Co-Authored-By: internal-model
```
```
 features/apar-management/ui/apar-scanner-dialog.tsx | 12 +++++++++++-
 features/apar-management/ui/apar-scanner.tsx        |  6 ++++++
 features/apar-management/ui/coba-lagi.test.ts       | 15 +++++++++++++++
 3 files changed, 32 insertions(+), 1 deletion(-)
 create mode 100644 features/apar-management/ui/coba-lagi.test.ts
```
Hash: 1a772af — only task files staged, `git diff HEAD -- firebase/` empty

## Implementation Notes
- `AparScanner` now exposes both refs: `onMountStop` (existing) + `onMountStart` (new). Both use `React.useEffect` with stable callbacks. `startCamera` remains `useCallback` with `[onScanned, onError]` deps, includes secure guards `isSecureContext` + `mediaDevices.getUserMedia` + `getCameraPermissionState() === "denied"` early return + `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` + fallback `Html5Qrcode.getCameras()` `deviceId exact` retry for `Overconstrained`/`NotFound` + stop/clear lifecycle `runningRef` + file scan fallback via hidden `apar-scanner-hidden`.
- `AparScannerDialog` keeps persistent container `open ? "block" : "hidden"` and `AparScanner` `dynamic ssr:false`. `Coba lagi` is activation-preserving: `await getCameraPermissionState()` then `await scannerStartRef.current?.()` within same `onClick` gesture triggers `Html5Qrcode.start` which triggers browser prompt when `perm === "prompt"`/`"unsupported"`/`"granted"`. `showDenied` reset on success, set on `denied`, overlap fixed via `perm !== 'granted' && !showDenied` pre-prompt card vs `showDenied || perm === 'denied'` denied card.
- Test harness uses `node:test` + `assert` matching existing `scanner-error.test.ts` pattern, avoids vitest dependency. Initial RED proves bug `0 !==1`, GREEN proves fix `1===1`. Integration not mocking Html5Qrcode directly — dialog logic unit test validates same-gesture `query → start` sequence.
- Preserved: secure guards `isSecureContext` + `mediaDevices`, fallback `Overconstrained` retry, stop/clear, QR canonical `parseScannedAparId` `/apar/APAR-001` only, Indonesian messages with `· ErrorName`, `console.error [APAR scanner]`, `min-h-11` 44px.

## Global Constraints Check
- Stack Next 16.1.3 React 19.2.3 TS strict Tailwind v4 Shadcn new-york, pnpm only — ok
- Firebase client only, no rules/index deploy — ok `git diff HEAD -- firebase/` empty
- QR canonical only APAR ID — ok, `data/qr.ts` untouched
- html5-qrcode 2.3.8 dynamic ssr:false hidden/block — ok
- ProtectedRoute gated (dashboard + /apar) — ok, no auth logic changed
- Indonesian messages + console.error — ok
- Verify `pnpm lint` `npx tsc --noEmit` `pnpm build` — ok
