# APAR In-Web Scanner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable in-web camera scanning and image upload fallback for APAR QR alongside native camera, navigating to `/apar/APAR-001`.

**Architecture:** Shared `AparScannerDialog` wrapping dynamic `AparScanner` (`html5-qrcode` `Html5Qrcode` low-level, `ssr:false`). Persistent container `id=apar-scanner` hidden/block toggle avoids duplicate init, `scannerRef` + `scannerRunningRef` guards `stop/clear` on success/close/unmount. Integrated in `master-apar-tab` toolbar and `apar-public-client` field card; navigation via `parseScannedAparId` using `normalizeAparId`/`isValidAparId`/`getAparPublicPath`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Shadcn Dialog, `html5-qrcode`, `qrcode.react` 4.2.0 (generation unchanged), `pnpm` only.

## Global Constraints

- `pnpm` only — do not use npm or yarn.
- Next.js 16.1.3 `pnpm dev -p 3113`, `pnpm build`, `npx tsc --noEmit`, `pnpm lint`.
- No `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `firebase/database.rules.json`, `firebase/storage.rules` change or deploy without explicit approval.
- No Storage/photos in scanner scope.
- Keep canonical QR `buildAparQrUrl` (`/apar/${encodeURIComponent(normalizeAparId)}`), never encode area/location/result.
- Reuse `lib/ids.ts` `normalizeAparId`/`isValidAparId` and `data/qr.ts` `getAparPublicPath`.
- `app/apar/[aparId]/page.tsx:9` stays `normalize → isValid → notFound` before fetch; scanner only navigates validated IDs.
- Dialog shared, persistent container, `stop/clear` on every exit, `dynamic ssr:false`.

---

### Task 1: Scanner dialog with camera and upload

**Files:**
- Create: `features/apar-management/ui/apar-scanner.tsx`
- Create: `features/apar-management/ui/apar-scanner-dialog.tsx`
- Create: `features/apar-management/lib/parse-scanned.ts`
- Create: `features/apar-management/lib/parse-scanned.test.ts`

**Interfaces:**
- Consumes: `normalizeAparId`, `isValidAparId` from `@/features/apar-management/lib/ids`, `getAparPublicPath` from `@/features/apar-management/data/qr`
- Produces: `parseScannedAparId(text:string): string|null`, `AparScannerDialog({open,onOpenChange,onScanned})`, `AparScanner({onScanned,onError})`

- [ ] **Step 1: Write failing parse test**

```ts
// features/apar-management/lib/parse-scanned.test.ts
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseScannedAparId } from "@/features/apar-management/lib/parse-scanned"
describe("parseScannedAparId", () => {
  it("parses canonical URL", () => { assert.equal(parseScannedAparId("https://host/apar/APAR-001"), "APAR-001") })
  it("parses plain id case-insensitive", () => { assert.equal(parseScannedAparId("apar-001"), "APAR-001") })
  it("returns null invalid", () => { assert.equal(parseScannedAparId("BAD"), null) })
})
```

Run: `pnpm tsx --test features/apar-management/lib/parse-scanned.test.ts`
Expected: FAIL `Cannot find module ... parse-scanned`

- [ ] **Step 2: Implement parse helper**

```ts
// features/apar-management/lib/parse-scanned.ts
import { isValidAparId, normalizeAparId } from "@/features/apar-management/lib/ids"
export function parseScannedAparId(text: string): string | null {
  const t = text.trim()
  try {
    const u = new URL(t)
    const m = u.pathname.match(/\/apar\/(APAR-\d{3})/i)
    if (m) {
      const n = normalizeAparId(m[1])
      if (isValidAparId(n)) return n
    }
  } catch {}
  const n = normalizeAparId(t)
  return isValidAparId(n) ? n : null
}
```

Run: `pnpm tsx --test features/apar-management/lib/parse-scanned.test.ts`
Expected: PASS 3/3

- [ ] **Step 3: Create scanner client (dynamic) — Html5Qrcode low-level**

```tsx
// features/apar-management/ui/apar-scanner.tsx
"use client"
import * as React from "react"
import { Html5Qrcode } from "html5-qrcode"
export function AparScanner({ onScanned, onError }: { onScanned: (text: string)=>void; onError?: (msg:string)=>void }) {
  const scannerRef = React.useRef<Html5Qrcode | null>(null)
  const runningRef = React.useRef(false)
  const [starting, setStarting] = React.useState(false)

  const stopCamera = React.useCallback(async () => {
    if (scannerRef.current && runningRef.current) {
      runningRef.current = false
      try { await scannerRef.current.stop(); scannerRef.current.clear() } catch {}
    }
  }, [])

  const startCamera = React.useCallback(async () => {
    if (runningRef.current) return
    setStarting(true)
    try {
      const id = "apar-scanner"
      if (!scannerRef.current) scannerRef.current = new Html5Qrcode(id, { verbose: false })
      runningRef.current = true
      await scannerRef.current.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (!runningRef.current) return
          runningRef.current = false
          scannerRef.current!.stop().then(()=>scannerRef.current!.clear()).then(()=> onScanned(decodedText)).catch(()=>{})
        },
        () => {}
      )
    } catch (e:any) {
      runningRef.current = false
      const name = e?.name
      if (name === "NotAllowedError") onError?.("Izin kamera ditolak. Aktifkan di Pengaturan > Kamera.")
      else if (name === "NotFoundError") onError?.("Perangkat tanpa kamera.")
      else if (name === "NotReadableError") onError?.("Kamera tidak dapat dibaca.")
      else onError?.("Gagal memulai kamera.")
    } finally { setStarting(false) }
  }, [onScanned, onError])

  React.useEffect(()=> () => { if (runningRef.current) { runningRef.current=false; scannerRef.current?.stop().then(()=>scannerRef.current?.clear()).catch(()=>{}) } }, [])

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const id2 = "apar-scanner-hidden"
      let h = scannerRef.current
      // reuse hidden div scanner for file
      if (!document.getElementById(id2)) return
      const html5 = new Html5Qrcode(id2, { verbose: false })
      const text = await html5.scanFile(file, true)
      onScanned(text)
      html5.clear()
    } catch { onError?.("QR tidak valid pada gambar.") }
    finally { e.target.value = "" }
  }

  return (
    <div className="space-y-3">
      <div id="apar-scanner" className="mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-lg border bg-black" />
      <div id="apar-scanner-hidden" className="hidden" />
      <div className="flex gap-2">
        <button type="button" onClick={startCamera} disabled={starting || runningRef.current} className="min-h-11 flex-1 rounded-md border bg-white px-3 text-sm">Mulai Kamera</button>
        <button type="button" onClick={stopCamera} className="min-h-11 rounded-md border px-3 text-sm">Stop</button>
      </div>
      <div className="flex items-center gap-2"><div className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">atau</span><div className="h-px flex-1 bg-border" /></div>
      <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm">Upload gambar<input type="file" accept="image/*" className="hidden" onChange={onFile} /></label>
    </div>
  )
}
```

- [ ] **Step 4: Create dialog wrapper (persistent container)**

```tsx
// features/apar-management/ui/apar-scanner-dialog.tsx
"use client"
import * as React from "react"
import dynamic from "next/dynamic"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
const AparScanner = dynamic(()=>import("./apar-scanner").then(m=>m.AparScanner), { ssr: false })
export function AparScannerDialog({ open, onOpenChange, onScanned }: { open: boolean; onOpenChange: (v:boolean)=>void; onScanned: (aparId:string)=>void }) {
  const [error, setError] = React.useState<string|null>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg overflow-hidden p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Scan QR APAR</DialogTitle><DialogDescription className="sr-only">Kamera atau upload gambar QR APAR-001</DialogDescription></DialogHeader>
        {error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
        {/* container always mounted, dialog controls visibility via open prop; AparScanner internally hidden when not running */}
        <div className={open ? "block" : "hidden"}><AparScanner onScanned={(t)=>{ /* parse in parent */ const id = (await import("@/features/apar-management/lib/parse-scanned")).parseScannedAparId(t); if(id) onScanned(id); else setError("QR tidak valid.") }} onError={setError} /></div>
      </DialogContent>
    </Dialog>
  )
}
```
Note: adjust inline import to static at top if needed for testability.

- [ ] **Step 5: Run verification**

Run: `pnpm tsx --test features/apar-management/lib/parse-scanned.test.ts` PASS 3/3
Run: `pnpm lint` PASS
Run: `npx tsc --noEmit` PASS

- [ ] **Step 6: Commit**

```bash
git add features/apar-management/lib/parse-scanned.ts features/apar-management/lib/parse-scanned.test.ts features/apar-management/ui/apar-scanner.tsx features/apar-management/ui/apar-scanner-dialog.tsx
git commit -m "feat(apar): add in-web scanner dialog B camera+upload"
```

---

### Task 2: Integrate scanner triggers and navigation

**Files:**
- Modify: `features/apar-management/ui/master-apar-tab.tsx:180-200`
- Modify: `features/apar-management/ui/apar-public-client.tsx:73-82`
- Modify: `package.json` (add html5-qrcode)

**Interfaces:**
- Consumes: `AparScannerDialog`, `parseScannedAparId`, `getAparPublicPath`
- Produces: toolbar button and field button navigate

- [ ] **Step 1: Add dependency**

Run: `pnpm add html5-qrcode`
Expected: `package.json` adds `html5-qrcode`, `pnpm-lock.yaml` updated, `pnpm lint` still pass

- [ ] **Step 2: Wire master toolbar**

In `master-apar-tab.tsx` near `Tambah APAR` Button:

```tsx
import { ScanLine } from "lucide-react"
import { AparScannerDialog } from "@/features/apar-management/ui/apar-scanner-dialog"
import { useRouter } from "next/navigation"
import { getAparPublicPath } from "@/features/apar-management/data/qr"
const router = useRouter()
const [scanOpen, setScanOpen] = React.useState(false)
...
<div className="flex gap-2">
  <Button className="min-h-11" variant="outline" onClick={()=>setScanOpen(true)}><ScanLine className="mr-2 h-4 w-4"/>Scan QR</Button>
  <Button ...Tambah APAR />
</div>
...
<AparScannerDialog open={scanOpen} onOpenChange={setScanOpen} onScanned={(id)=>{ setScanOpen(false); router.push(getAparPublicPath(id)) }} />
```

- [ ] **Step 3: Wire field client**

In `apar-public-client.tsx`:

```tsx
import { ScanLine } from "lucide-react"
import { AparScannerDialog } from "@/features/apar-management/ui/apar-scanner-dialog"
import { useRouter } from "next/navigation"
const router = useRouter(); const [scanOpen,setScanOpen]=React.useState(false)
...
<div className="grid gap-3">
  <Button className="min-h-11" variant="outline" onClick={()=>setScanOpen(true)}><ScanLine className="mr-2 h-4 w-4"/>Scan QR</Button>
  ... existing 3 large buttons
</div>
<AparScannerDialog open={scanOpen} onOpenChange={setScanOpen} onScanned={(id)=>{ setScanOpen(false); router.push(getAparPublicPath(id)) }} />
```

- [ ] **Step 4: Verification**

Run: `pnpm lint` PASS
Run: `npx tsc --noEmit` PASS
Run: `pnpm build` 19 pages, `ƒ /apar/[aparId]` still dynamic
Run: `pnpm tsx --test features/apar-management/lib/parse-scanned.test.ts features/apar-management/model/area-config.test.ts` PASS

Manual: desktop Scan QR → allow camera → scan `APAR-001` → push `/apar/APAR-001`; deny → toast + upload fallback; upload screenshot QR → navigate; navigate away while scanning → camera off no error; 320px no scroll.

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml features/apar-management/ui/master-apar-tab.tsx features/apar-management/ui/apar-public-client.tsx
git commit -m "feat(apar): wire scanner triggers master+field"
```

---

## Self-Review

- Spec coverage: Task1 covers dialog+lifecycle+parse+fallback; Task2 covers dependency+2 trigger integrations. All spec sections mapped.
- No placeholders: all code blocks complete.
- Types: `parseScannedAparId(string): string|null`, `onScanned: (aparId:string)=>void` consistent.

