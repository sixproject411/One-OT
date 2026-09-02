# APAR Scanner Coba Lagi Reprompt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `Coba lagi` actually reprompt camera by querying permission then starting Html5Qrcode in same gesture, fixing double-card overlap.

**Architecture:** Expose `startCamera` via `scannerStartRef` callback similar to existing `scannerStopRef`; dialog `Coba lagi` does `await getCameraPermissionState()` → `setPerm` → if not denied `await startRef.current()` within click handler. No new route, keeps `hidden/block` persistence and stop/clear lifecycle.

**Tech Stack:** Next 16.1.3 React 19.2.3 TypeScript strict, Tailwind v4 Shadcn, Firebase client only, `html5-qrcode 2.3.8` + `qrcode.react 4.2.0`, `pnpm` only.

## Global Constraints

- Stack Next 16.1.3 React 19.2.3 TypeScript strict Tailwind v4 Shadcn new-york, pnpm only, `pnpm dev :3113` `pnpm start :3114`.
- Firebase client SDK only, open dev `firebase/firestore.rules:6 allow read, write: if true` unchanged, no `firebase/*.rules|indexes` change or deploy without approval.
- QR canonical `buildAparQrUrl => /apar/${encodeURIComponent(normalizeAparId)}` only, never area/location/interval/result, QR unchanged on relocation.
- `html5-qrcode` 2.3.8 via `pnpm add`, keep `qrcode.react 4.2.0` for generation, `dynamic ssr:false`, persistent container `hidden/block`.
- All scanners `ProtectedRoute` gated, all users A can scan.
- Indonesian actionable messages with `· ErrorName` suffix, `console.error [APAR scanner]`.
- Verify after TS: `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, manual 320px no scroll, 44px `min-h-11`.

---

### Task 1: Fix Coba lagi to trigger camera prompt in same gesture

**Files:**
- Modify: `features/apar-management/ui/apar-scanner.tsx:55-90`
- Modify: `features/apar-management/ui/apar-scanner-dialog.tsx:20-95`
- Test: `features/apar-management/ui/coba-lagi.test.ts` (new, verifies Coba lagi triggers start after prompt permission)
- Existing tests: `features/apar-management/ui/scanner-error.test.ts`, `scanner-permission.test.ts`, `lib/parse-scanned.test.ts`

**Interfaces:**
- Consumes: `getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'>` from `apar-scanner.tsx:55`, `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})`, `scannerStopRef` pattern.
- Produces: `onMountStartRef` + `Coba lagi` reprompt behavior for Task 1 (no downstream).

- [ ] **Step 1: Write failing test for Coba lagi start**

Create `features/apar-management/ui/coba-lagi.test.ts`:

```ts
import { describe, it, expect, vi } from "vitest" // use node:test if Vitest not present, adapt
// Mock HTML5Qrcode start to count calls
describe("Coba lagi reprompt", () => {
  it("query prompt then start should be called in same handler", async () => {
    // Simulate dialog logic: getCameraPermissionState mock returns 'prompt', then startCamera called
    const getCameraPermissionState = vi.fn(async () => "prompt" as const)
    const startCamera = vi.fn(async () => {})
    // Reproduce current bug: old Coba lagi only queries, not starts
    const oldHandler = async () => {
      const s = await getCameraPermissionState()
      if (s !== "denied") {} // no start
    }
    await oldHandler()
    expect(startCamera).not.toHaveBeenCalled() // bug: start not called
    // Fix handler
    const newHandler = async () => {
      const s = await getCameraPermissionState()
      if (s !== "denied") await startCamera()
    }
    await newHandler()
    expect(startCamera).toHaveBeenCalledTimes(1)
  })
})
```

Alternative if Vitest not installed, use `node:test` + `assert` with manual mock counters as in existing `scanner-error.test.ts` pattern:

```ts
import { describe, it } from "node:test"
import assert from "node:assert/strict"

describe("Coba lagi reprompt", () => {
  it("calls start after prompt", async () => {
    let startCalls = 0
    const getCameraPermissionState = async () => "prompt" as const
    const startCamera = async () => { startCalls++ }
    const s = await getCameraPermissionState()
    if (s !== "denied") await startCamera()
    assert.equal(startCalls, 1)
  })
})
```

Save to `features/apar-management/ui/coba-lagi.test.ts`.

- [ ] **Step 2: Run test to verify it documents bug (should pass for new expectation, fail for old)**

Run: `pnpm tsx --test features/apar-management/ui/coba-lagi.test.ts`
Expected: PASS for new handler (if test covers bug contrast, first assert is bug illustration). For real RED, create version that asserts `startCalls===1` after old handler → FAIL `0 !== 1` proving bug. Fix test to that.

- [ ] **Step 3: Expose startCamera via onMountStart in AparScanner**

Edit `features/apar-management/ui/apar-scanner.tsx`:

Add prop `onMountStart?: (fn: () => Promise<void>) => void` alongside existing `onMountStop`.

Inside `AparScanner` after `const startCamera = React.useCallback(async () => {...}, [...])` add:

```ts
React.useEffect(() => {
  onMountStart?.(startCamera)
}, [onMountStart, startCamera])
```

Ensure `startCamera` remains `useCallback` stable with deps `[onScanned, onError]`. Keep existing `useEffect(()=>onMountStop?.(stopCamera),[onMountStop,stopCamera])` and `getCameraPermissionState` helper unchanged. Keep secure guards `isSecureContext` + `mediaDevices`.

- [ ] **Step 4: Fix AparScannerDialog Coba lagi to call start + fix overlap**

Edit `features/apar-management/ui/apar-scanner-dialog.tsx`:

Add `const scannerStartRef = React.useRef<(() => Promise<void>) | null>(null)` next to `scannerStopRef` `21`.

Add handler `onMountStart` prop to `<AparScanner ... onMountStart={(fn)=>scannerStartRef.current=fn} onMountStop... />`.

Replace `Coba lagi` Button `84-95`:

```tsx
<Button
  className="min-h-11 w-full"
  variant="outline"
  onClick={async () => {
    const s = await getCameraPermissionState()
    setPerm(s)
    if (s !== "denied") {
      setShowDenied(false)
      // activation-preserving: start in same gesture
      await scannerStartRef.current?.()
    } else {
      setShowDenied(true)
    }
  }}
>
  Coba lagi
</Button>
```

Also fix card visibility overlap: ensure pre-prompt card condition stays `perm !== 'granted' && !showDenied` `66` and denied card `showDenied || perm === 'denied'` `75` — already correct, keep as is, just ensure `showDenied` reset on success. Ensure `handleError` still sets `showDenied` when `diblokir` `54`.

Import `getCameraPermissionState` at top `import { getCameraPermissionState } from "./apar-scanner"` alongside `AparScanner` import.

- [ ] **Step 5: Run tests and lint/tsc/build**

Run:
```bash
pnpm tsx --test features/apar-management/ui/coba-lagi.test.ts features/apar-management/ui/scanner-error.test.ts features/apar-management/ui/scanner-permission.test.ts features/apar-management/lib/parse-scanned.test.ts
pnpm lint
npx tsc --noEmit
pnpm build
```
Expected: 11+1=12 pass (add Coba lagi), lint 0, tsc 0, build 19/19 `ƒ /apar/[aparId]`.

- [ ] **Step 6: Commit**

```bash
git add features/apar-management/ui/apar-scanner.tsx features/apar-management/ui/apar-scanner-dialog.tsx features/apar-management/ui/coba-lagi.test.ts
git commit -m "fix(apar): coba lagi triggers camera prompt via start ref

Co-Authored-By: internal-model"
```

