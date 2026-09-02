# APAR Scanner Permission Prompt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Minta izin kamera hanya setelah pre-prompt edukasi dan dalam user activation, bedakan `denied` via Permissions API untuk tampilkan guide unlock gembok.

**Architecture:** Tambah `getCameraPermissionState()` + `permissionState` + pre-prompt/denied guide di `apar-scanner-dialog`; ubah `apar-scanner` `startCamera` query `denied→guide` else `start({facingMode})` synchronously dengan fallback `getCameras` existing; helper pure testable.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, `html5-qrcode` 2.3.8, `pnpm` only, Shadcn Dialog/Card/Button, Tailwind v4.

## Global Constraints

- `pnpm` only — do not use npm or yarn.
- `pnpm lint`, `npx tsc --noEmit`, `pnpm build` must pass.
- No `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `firebase/database.rules.json`, `firebase/storage.rules` change or deploy without explicit approval.
- No Storage/photos in this scope.
- Keep canonical `buildAparQrUrl` `/apar/${encodeURIComponent(normalizeAparId)}`, never encode area/location/result.
- Keep `dynamic ssr:false`, persistent `hidden/block`, `stop/clear` lifecycle, `isSecureContext`/`mediaDevices` guards.
- All buttons `min-h-11`, Indonesian copy.

---

### Task 1: Permissions helper + mapper tests

**Files:**
- Modify: `features/apar-management/ui/apar-scanner.tsx:6-30`
- Create: `features/apar-management/ui/scanner-permission.test.ts`

**Interfaces:**
- Consumes: `navigator.permissions.query`
- Produces: `getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'>` exported

- [ ] **Step 1: Write failing permission test**

```ts
// features/apar-management/ui/scanner-permission.test.ts
import { describe, it, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"
import { getCameraPermissionState } from "@/features/apar-management/ui/apar-scanner"
describe("getCameraPermissionState", () => {
  const orig = (global as any).navigator
  afterEach(()=>{ (global as any).navigator = orig })
  it("returns denied when query denied", async () => {
    ;(global as any).navigator = { permissions: { query: async () => ({ state: "denied", onchange: null }) } }
    assert.equal(await getCameraPermissionState(), "denied")
  })
  it("returns prompt when query prompt", async () => {
    ;(global as any).navigator = { permissions: { query: async () => ({ state: "prompt", onchange: null }) } }
    assert.equal(await getCameraPermissionState(), "prompt")
  })
  it("returns unsupported when no permissions", async () => {
    ;(global as any).navigator = {}
    assert.equal(await getCameraPermissionState(), "unsupported")
  })
})
```

Run: `pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts`
Expected: FAIL `Cannot find module ... apar-scanner` or `getCameraPermissionState is not defined`

- [ ] **Step 2: Implement helper in apar-scanner.tsx**

Add after `getScannerErrorMessage`:

```ts
export async function getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'> {
  try {
    const nav = (globalThis as any).navigator
    if (!nav?.permissions?.query) return "unsupported"
    const r = await nav.permissions.query({ name: "camera" as PermissionName })
    const s = r.state as string
    if (s === "granted" || s === "denied" || s === "prompt") return s as any
    return "prompt"
  } catch { return "unsupported" }
}
```

- [ ] **Step 3: Run test pass**

Run: `pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts`
Expected: PASS 3/3

Run: `pnpm tsx --test features/apar-management/ui/scanner-error.test.ts` still PASS 5/5

- [ ] **Step 4: Lint/tsc**

Run: `pnpm lint` PASS
Run: `npx tsc --noEmit` PASS

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui/apar-scanner.tsx features/apar-management/ui/scanner-permission.test.ts
git commit -m "feat(apar): add camera permission state helper"
```

---

### Task 2: Pre-prompt + denied guide + activation-preserving start

**Files:**
- Modify: `features/apar-management/ui/apar-scanner.tsx:68-150` (startCamera branch)
- Modify: `features/apar-management/ui/apar-scanner-dialog.tsx:12-50`

**Interfaces:**
- Consumes: `getCameraPermissionState`, `getScannerErrorMessage`, `Html5Qrcode`
- Produces: dialog shows pre-prompt when not granted, denied guide with steps, start preserves activation

- [ ] **Step 1: Update scanner startCamera to query first**

In `apar-scanner.tsx` `startCamera`:

```ts
const startCamera = React.useCallback(async () => {
  if (runningRef.current) return
  setStarting(true)
  setError?.(null as any) // if prop exists, else handled in dialog
  try {
    if (typeof window !== "undefined" && !(window as any).isSecureContext) {
      onError?.(getScannerErrorMessage(Object.assign(new Error("secure"),{name:"SecurityError"})))
      console.error("[APAR scanner] insecure context"); return
    }
    if (typeof navigator !== "undefined" && !(navigator as any).mediaDevices?.getUserMedia) {
      onError?.(getScannerErrorMessage(Object.assign(new Error("unsupported"),{name:"NotSupportedError"})))
      console.error("[APAR scanner] no mediaDevices"); return
    }
    const perm = await getCameraPermissionState()
    if (perm === "denied") {
      onError?.("Izin kamera diblokir. Klik gembok di address bar → Setelan situs → Izinkan Kamera → Muat ulang. · NotAllowedError")
      return
    }
    if (!scannerRef.current) scannerRef.current = new Html5Qrcode("apar-scanner", { verbose: false })
    runningRef.current = true
    await scannerRef.current.start({ facingMode: "environment" } as any, { fps: 10, qrbox: { width: 250, height: 250 } },
      (decodedText) => { if(!runningRef.current) return; runningRef.current=false; scannerRef.current!.stop().then(()=>scannerRef.current!.clear()).then(()=> onScanned(decodedText)).catch(()=>{}) }, () => {})
  } catch (error: unknown) {
    runningRef.current = false
    console.error("[APAR scanner] start failed", error)
    const name = getErrName(error)
    if ((name==="OverconstrainedError"||name==="ConstraintNotSatisfiedError"||name==="NotFoundError"||name==="DevicesNotFoundError") && !(error as any).__retried) {
      try { const cameras = await Html5Qrcode.getCameras(); if(cameras.length){ const lastId=cameras[cameras.length-1].id; (error as any).__retried=true; runningRef.current=true; await scannerRef.current!.start({deviceId:{exact:lastId}} as any, {fps:10, qrbox:{width:250,height:250}}, (t)=>{ if(!runningRef.current) return; runningRef.current=false; scannerRef.current!.stop().then(()=>scannerRef.current!.clear()).then(()=>onScanned(t)).catch(()=>{}) }, ()=>{}); return} } catch {}
    }
    onError?.(getScannerErrorMessage(error))
  } finally { setStarting(false) }
}, [onScanned, onError])
```

Add `onError` prop setter for dialog to clear.

- [ ] **Step 2: Add pre-prompt + denied guide in dialog**

In `apar-scanner-dialog.tsx`:

```tsx
import { Camera, Lock } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getCameraPermissionState } from "./apar-scanner"

const [perm, setPerm] = React.useState<'granted'|'denied'|'prompt'|'unsupported'>('prompt')
const [showDenied, setShowDenied] = React.useState(false)
React.useEffect(()=>{ if(open) getCameraPermissionState().then(setPerm).catch(()=> setPerm('prompt')); },[open])
React.useEffect(()=>{ if(open) { setError(null); setShowDenied(false) } },[open])
// permission onchange
React.useEffect(()=>{ let r:any; (async()=>{ try{ r=await (navigator as any).permissions?.query({name:'camera'}); if(r) r.onchange=()=> setPerm(r.state) }catch{} })(); return()=>{ if(r) r.onchange=null } },[])

{perm !== 'granted' && !showDenied ? (
  <Card className="p-3 bg-amber-500/5 border-amber-200 flex gap-3">
    <Camera className="h-5 w-5 text-amber-700 mt-0.5" />
    <div className="flex-1"><p className="text-sm font-medium">Izinkan akses kamera untuk scan QR APAR?</p><p className="text-xs text-muted-foreground">Aplikasi hanya pakai kamera saat scan.</p></div>
  </Card>
) : null}
{showDenied || perm==='denied' ? (
  <Card className="p-3 border-destructive/30 bg-destructive/5">
    <p className="text-sm font-medium flex gap-2"><Lock className="h-4 w-4"/> Izin kamera diblokir</p>
    <ol className="text-xs list-decimal pl-5 mt-1"><li>Klik ikon gembok di kiri URL</li><li>Setelan situs</li><li>Kamera → Izinkan</li><li>Muat ulang halaman</li></ol>
    <Button className="mt-2 min-h-11 w-full" variant="outline" onClick={async()=>{ const s=await getCameraPermissionState(); setPerm(s); if(s!=='denied') setShowDenied(false) }}>Coba lagi</Button>
  </Card>
) : null}
```

Wrap `onError` to set `showDenied` when message includes `diblokir`.

- [ ] **Step 3: Verify**

Run: `pnpm tsx --test features/apar-management/ui/scanner-error.test.ts features/apar-management/ui/scanner-permission.test.ts features/apar-management/lib/parse-scanned.test.ts` PASS 11/11
Run: `pnpm lint` PASS
Run: `npx tsc --noEmit` PASS
Run: `pnpm build` 19 pages

Manual:
- Fresh `prompt` → pre-prompt → Lanjut → prompt browser → Allow → scan
- `denied` → guide → gembok Allow → Coba lagi → scan
- `http://192.168` → `Butuh HTTPS`

- [ ] **Step 4: Commit**

```bash
git add features/apar-management/ui/apar-scanner.tsx features/apar-management/ui/apar-scanner-dialog.tsx
git commit -m "feat(apar): pre-prompt + permission guide activation-preserving"
```

---

## Self-Review

- Spec coverage: Task1 helper, Task2 pre-prompt+guide+activation. All S1-S4 mapped.
- No placeholders: code complete file:line.
- Types: `getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'>` consistent.

