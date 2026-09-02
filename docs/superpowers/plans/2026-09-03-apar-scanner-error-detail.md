# APAR Scanner Error Detail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti pesan generik `Gagal memulai kamera` jadi Indonesian actionable + kode `· Name: message` + auto-fallback kamera belakang.

**Architecture:** Ubah `apar-scanner.tsx` guard `isSecureContext`/`mediaDevices`, mapper 8 name + legacy alias, string parse, `console.error`, sekali fallback `getCameras()` last device `Overconstrained`/`NotFound`; ubah `apar-scanner-dialog.tsx` clear error on open & stop on close; tambah unit test mapper.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, `html5-qrcode` 2.3.8 `Html5Qrcode` low-level, `pnpm` only, Shadcn Dialog, Tailwind v4.

## Global Constraints

- `pnpm` only — do not use npm or yarn.
- `pnpm dev -p 3113`, `pnpm build`, `npx tsc --noEmit`, `pnpm lint` must pass.
- No `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `firebase/database.rules.json`, `firebase/storage.rules` change or deploy without explicit approval.
- No Storage/photos in this scope.
- Keep canonical `buildAparQrUrl` `/apar/${encodeURIComponent(normalizeAparId)}`, never encode area/location/result.
- Keep `dynamic ssr:false`, persistent `hidden/block`, `stop/clear` lifecycle.
- All buttons `min-h-11`, `extend-touch-target` where icon, `max-w-[320px]` scanner, Indonesian copy.

---

### Task 1: Mapper lengkap + guard + auto-fallback

**Files:**
- Modify: `features/apar-management/ui/apar-scanner.tsx:21-50`
- Create: `features/apar-management/ui/scanner-error.test.ts`

**Interfaces:**
- Consumes: `Html5Qrcode`, `Html5Qrcode.getCameras`, `normalizeAparId` not needed
- Produces: `getScannerErrorMessage(err: unknown): string` exported pure for test, `startCamera` now with 8-name mapper + fallback

- [ ] **Step 1: Write failing mapper test**

```ts
// features/apar-management/ui/scanner-error.test.ts
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { getScannerErrorMessage } from "@/features/apar-management/ui/apar-scanner"
describe("getScannerErrorMessage", () => {
  it("maps NotAllowedError", () => {
    const m = getScannerErrorMessage(Object.assign(new Error("x"), { name: "NotAllowedError" }))
    assert.match(m, /Izin kamera ditolak/)
    assert.match(m, /NotAllowedError/)
  })
  it("maps SecurityError", () => {
    const m = getScannerErrorMessage(Object.assign(new Error("Only secure origins"), { name: "SecurityError" }))
    assert.match(m, /HTTPS/)
  })
  it("maps Overconstrained with constraint", () => {
    const e = Object.assign(new Error("facingMode"), { name: "OverconstrainedError", constraint: "facingMode" })
    const m = getScannerErrorMessage(e)
    assert.match(m, /Kamera belakang tidak cocok/)
    assert.match(m, /facingMode/)
  })
  it("maps string error", () => {
    const m = getScannerErrorMessage("NotFoundError: DevicesNotFoundError")
    assert.match(m, /Tidak ada kamera/)
  })
  it("maps insecure string", () => {
    const m = getScannerErrorMessage("TypeError: mediaDevices is undefined")
    assert.match(m, /tidak mendukung|HTTPS/)
  })
})
```

Run: `pnpm tsx --test features/apar-management/ui/scanner-error.test.ts`
Expected: FAIL `Cannot find module ... apar-scanner` or `getScannerErrorMessage is not defined`

- [ ] **Step 2: Export mapper helper + guards in scanner**

In `features/apar-management/ui/apar-scanner.tsx` top after imports, add export:

```ts
export function getErrName(err: unknown): string {
  if (typeof err === "string") {
    const m = err.match(/(NotAllowedError|PermissionDeniedError|PermissionDismissedError|NotFoundError|DevicesNotFoundError|NotReadableError|TrackStartError|OverconstrainedError|ConstraintNotSatisfiedError|SecurityError|AbortError|NotSupportedError|TypeError)/)
    if (m) return m[1].replace("DevicesNotFoundError","NotFoundError").replace("PermissionDeniedError","NotAllowedError").replace("TrackStartError","NotReadableError").replace("ConstraintNotSatisfiedError","OverconstrainedError")
    return "UnknownError"
  }
  return ((err as any)?.name as string) ?? "UnknownError"
}
export function getErrMessage(err: unknown): string {
  if (typeof err === "string") return err
  return ((err as any)?.message as string) ?? String(err)
}
export function getScannerErrorMessage(err: unknown): string {
  const nameRaw = getErrName(err)
  const msg = getErrMessage(err)
  const name = nameRaw.replace("PermissionsPolicyError","NotAllowedError")
  const n = name
  if (typeof window !== "undefined" && !(window as any).isSecureContext) return `Kamera butuh HTTPS atau localhost. Buka via https:// · SecurityError`
  if (typeof navigator !== "undefined" && !(navigator as any).mediaDevices?.getUserMedia) return `Perangkat/browser tidak mendukung kamera. · NotSupportedError`
  if (n === "NotAllowedError" || n === "PermissionDeniedError" || n === "PermissionDismissedError") return `Izin kamera ditolak. Aktifkan di Pengaturan > Privasi > Kamera. · NotAllowedError`
  if (n === "NotFoundError" || n === "DevicesNotFoundError") return `Tidak ada kamera ditemukan. Gunakan Upload gambar. · NotFoundError`
  if (n === "NotReadableError" || n === "TrackStartError") return `Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain. · NotReadableError`
  if (n === "OverconstrainedError" || n === "ConstraintNotSatisfiedError") {
    const constraint = (err as any)?.constraint ?? "facingMode"
    return `Kamera belakang tidak cocok (${constraint}). Mencoba kamera lain... · OverconstrainedError`
  }
  if (n === "SecurityError") return `Kamera butuh HTTPS atau localhost. Buka via https:// · SecurityError`
  if (n === "AbortError") return `Kamera dibatalkan. Coba lagi. · AbortError`
  if (n === "NotSupportedError") return `Browser tidak mendukung kamera. · NotSupportedError`
  if (n === "TypeError") return `Browser tidak mendukung kamera. · TypeError`
  return `Gagal memulai kamera · ${n}: ${msg}`
}
```

Keep existing `AparScanner` component below, but replace catch:

```ts
  } catch (error: unknown) {
    runningRef.current = false
    console.error("[APAR scanner] start failed", error)
    const mapped = getScannerErrorMessage(error)
    // auto-fallback once for Overconstrained/NotFound
    const name = getErrName(error)
    if ((name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError" || name === "NotFoundError" || name === "DevicesNotFoundError") && ! (error as any).__retried) {
      try {
        const cameras = await Html5Qrcode.getCameras()
        if (cameras.length) {
          const lastId = cameras[cameras.length - 1].id
          ;(error as any).__retried = true
          runningRef.current = true
          await scannerRef.current!.start({ deviceId: { exact: lastId } } as any, { fps: 10, qrbox: { width: 250, height: 250 } }, (decodedText) => {
            if (!runningRef.current) return
            runningRef.current = false
            scannerRef.current!.stop().then(()=>scannerRef.current!.clear()).then(()=> onScanned(decodedText)).catch(()=>{})
          }, () => {})
          return
        }
      } catch {}
    }
    onError?.(mapped)
  } finally { setStarting(false) }
```

Also add top guard before start:

```ts
  if (typeof window !== "undefined" && !(window as any).isSecureContext) { onError?.(getScannerErrorMessage(Object.assign(new Error("secure"),{name:"SecurityError"}))); console.error("[APAR scanner] insecure context"); setStarting(false); return }
  if (typeof navigator !== "undefined" && !(navigator as any).mediaDevices?.getUserMedia) { onError?.(getScannerErrorMessage(Object.assign(new Error("unsupported"),{name:"NotSupportedError"}))); console.error("[APAR scanner] no mediaDevices"); setStarting(false); return }
```

- [ ] **Step 3: Run test to verify pass**

Run: `pnpm tsx --test features/apar-management/ui/scanner-error.test.ts`
Expected: PASS 5/5

Run: `pnpm tsx --test features/apar-management/lib/parse-scanned.test.ts` still PASS 3/3

- [ ] **Step 4: Run lint/tsc**

Run: `pnpm lint` PASS
Run: `npx tsc --noEmit` PASS

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui/apar-scanner.tsx features/apar-management/ui/scanner-error.test.ts
git commit -m "feat(apar): detailed scanner error mapper + secure guard + fallback"
```

---

### Task 2: Lifecycle clear/stop + scanFile detail

**Files:**
- Modify: `features/apar-management/ui/apar-scanner-dialog.tsx:20-32`
- Modify: `features/apar-management/ui/apar-scanner.tsx:64-78` (scanFile catch)

**Interfaces:**
- Consumes: `getScannerErrorMessage`, `stopCamera` ref from Task1
- Produces: dialog error cleared on open, camera stopped on close, scanFile mapped message

- [ ] **Step 1: Patch dialog clear + stop on !open**

In `apar-scanner-dialog.tsx`, after `const [error, setError]` add:

```ts
const scannerStopRef = React.useRef<(() => Promise<void>) | null>(null)
React.useEffect(() => { if (open) setError(null) }, [open])
React.useEffect(() => { if (!open) scannerStopRef.current?.() }, [open])
```

Pass ref to AparScanner via prop `onStopRef` or via exposing: simplest add prop `onMountStop?: (fn:()=>Promise<void>)=>void` to AparScanner and call `onMountStop(stopCamera)`.

In `AparScanner` add prop `onMountStop?: (fn:()=>Promise<void>)=>void` and inside `const stopCamera = ...` add `React.useEffect(()=>{ onMountStop?.(stopCamera) },[onMountStop, stopCamera])`

Dialog render:

```tsx
<AparScanner onScanned={(t)=>{const id=parseScannedAparId(t); if(id){ setError(null); onScanned(id)} else setError("QR tidak valid.")}} onError={setError} onMountStop={(fn)=>{ scannerStopRef.current = fn }} />
```

- [ ] **Step 2: Detail scanFile catch**

In `apar-scanner.tsx` `onFile catch`:

```ts
  } catch (err: unknown) {
    console.error("[APAR scanner] scanFile failed", err)
    const m = getScannerErrorMessage(err)
    // if mapper says generic fallback, override to QR image message
    if (m.includes("Gagal memulai kamera")) onError?.(`QR tidak valid pada gambar · ${getErrName(err)}: ${getErrMessage(err)}`)
    else onError?.(`QR tidak valid pada gambar · ${getErrName(err)}`)
  }
```

- [ ] **Step 3: Verify**

Run: `pnpm tsx --test features/apar-management/ui/scanner-error.test.ts features/apar-management/lib/parse-scanned.test.ts` PASS 8/8
Run: `pnpm lint` PASS
Run: `npx tsc --noEmit` PASS
Run: `pnpm build` 19 pages, `ƒ /apar/[aparId]` dynamic

Manual:
- `http://192.168` → immediate `Kamera butuh HTTPS`
- `desktop tanpa belakang` → `Kamera belakang tidak cocok ... Mencoba` → fallback success or `Gunakan Upload`
- `deny` → `Izin ditolak`
- `busy` second tab → `sedang dipakai`
- `close` mid-scan → LED off
- `reopen` → error cleared
- `upload bad image` → `QR tidak valid pada gambar · ...`

- [ ] **Step 4: Commit**

```bash
git add features/apar-management/ui/apar-scanner.tsx features/apar-management/ui/apar-scanner-dialog.tsx
git commit -m "fix(apar): clear error on open + stop on close + scanFile detail"
```

---

## Self-Review

- Spec coverage: Task1 covers S1+S2 mapper+guard+fallback, Task2 covers S3 lifecycle+scanFile, S4 verification in both. All spec sections mapped.
- No placeholders: code blocks complete with exact file paths.
- Types: `getErrName(string|DOMException): string`, `getScannerErrorMessage(unknown): string`, `onScanned(string)=>void` consistent.

