# Task 1 Report — Camera permission state helper

## Status
DONE — base 6f66bad

## Changed Files
- `features/apar-management/ui/apar-scanner.tsx:55-64` — adds `export async function getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'>` via `navigator.permissions.query` try/catch, `globalThis` guard, `unsupported` fallback, unknown-state → `prompt`
- `features/apar-management/ui/scanner-permission.test.ts:1-37` — 3-case RED/GREEN harness (`denied` → `denied`, `prompt` → `prompt`, no `permissions` → `unsupported`), `Object.defineProperty` mock for Node 24 `global.navigator` getter

Unchanged per constraints: `firebase/firestore.rules`, `firebase/database.rules.json`, `firebase/storage.rules`, `firestore.indexes.json` (no deploy)

## RED Evidence
Command:
```bash
pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts
```
Before helper export (base 6f66bad, `getCameraPermissionState` missing):
```
▶ getCameraPermissionState
  ✖ returns denied when query denied (2.36ms)
  ✖ returns prompt when query prompt (0.73ms)
  ✖ returns unsupported when no permissions (0.57ms)
✖ getCameraPermissionState (5.64ms)
ℹ tests 3
ℹ pass 0
ℹ fail 3
✖ failing tests:
  TypeError [Error]: (0 , import_apar_scanner.getCameraPermissionState) is not a function
      at TestContext.<anonymous> (features/apar-management/ui/scanner-permission.test.ts:27:24)
  TypeError [Error]: (0 , import_apar_scanner.getCameraPermissionState) is not a function
      at TestContext.<anonymous> (features/apar-management/ui/scanner-permission.test.ts:31:24)
  TypeError [Error]: (0 , import_apar_scanner.getCameraPermissionState) is not a function
      at TestContext.<anonymous> (features/apar-management/ui/scanner-permission.test.ts:35:24)
```
Note: Node 24 exposes `global.navigator` as getter-only (`configurable:true, set:undefined`). Direct `(global as any).navigator = ...` throws `Cannot set property navigator of #<Object> which has only a getter`. Test uses `Object.defineProperty(globalThis, "navigator", {value, writable:true, configurable:true})` with `afterEach` restore via saved descriptor to keep RED focused on missing export.

## GREEN Evidence
Command:
```bash
pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts
```
After `apar-scanner.tsx:55-64` helper:
```
▶ getCameraPermissionState
  ✔ returns denied when query denied (1.34ms)
  ✔ returns prompt when query prompt (0.46ms)
  ✔ returns unsupported when no permissions (0.40ms)
✔ getCameraPermissionState (3.75ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

Regression (existing mapper):
```bash
pnpm tsx --test features/apar-management/ui/scanner-error.test.ts
```
```
▶ getScannerErrorMessage
  ✔ maps NotAllowedError (1.54ms)
  ✔ maps SecurityError (0.22ms)
  ✔ maps Overconstrained with constraint (0.28ms)
  ✔ maps string error (0.33ms)
  ✔ maps insecure string (0.28ms)
✔ getScannerErrorMessage (4.22ms)
ℹ tests 5
ℹ pass 5
ℹ fail 0
```

Combined:
```bash
pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts features/apar-management/ui/scanner-error.test.ts
# ℹ tests 8  pass 8  fail 0
```

## Verification
```bash
pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts features/apar-management/ui/scanner-error.test.ts  # PASS 8/8
pnpm lint                                                                                 # PASS (no output)
npx tsc --noEmit                                                                        # PASS (no output)
```
- Lint: `apar-scanner.tsx` `any` lines suppressed with `// eslint-disable-next-line @typescript-eslint/no-explicit-any` (keeps brief code verbatim); `scanner-permission.test.ts` uses `/* eslint-disable @typescript-eslint/no-explicit-any */` + removes unused `beforeEach`.
- No firebase rules change: `git diff HEAD -- firebase/` empty.

## Commit
```
feat(apar): add camera permission state helper
```
```
 features/apar-management/ui/apar-scanner.tsx         | 13 +++++++++++++
 features/apar-management/ui/scanner-permission.test.ts | 37 +++++++++++++++++++++++++++++++++++++
 2 files changed, 50 insertions(+)
```

## Implementation Notes
- Helper spec: `try { nav = (globalThis as any).navigator; if (!nav?.permissions?.query) return "unsupported"; r = await nav.permissions.query({name:"camera"}); s=r.state; if granted/denied/prompt return s; return "prompt"; } catch { return "unsupported" }`
- Uses `globalThis` (works in Node + browser) vs `navigator` global which Node 24 polyfills as getter.
- Returns `unsupported` on missing `permissions.query` or any exception, `prompt` for unknown states.
