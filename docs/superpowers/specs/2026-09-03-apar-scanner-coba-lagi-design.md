# APAR Scanner Coba Lagi Reprompt Design

**Status:** Approved — best practice A activation-preserving.

**Feature ID:** `apar-management` scanner reprompt

**Purpose:** Fix `Coba lagi` yang hanya `permissions.query` read-only sehingga tidak pernah trigger browser camera prompt. Ganti jadi `query` + `startCamera` dalam satu user gesture agar `prompt -> granted` sukses.

## Scope

Current bug `apar-scanner-dialog.tsx:84-95` `onClick Coba lagi` hanya:
```ts
const s = await getCameraPermissionState()
setPerm(s)
if(s !== 'denied') setShowDenied(false)
```
`navigator.permissions.query({name:'camera'})` me-return `prompt/denied/granted` tanpa popup (Exa StackOverflow + MDN). Hanya `Html5Qrcode.start({facingMode:"environment"})` -> `getUserMedia` yang memicu permission bar. Setelah user ubah Allow via gembok, state jadi `prompt`, butuh `getUserMedia` lagi.

In scope:
- Expose `startCamera` via ref `scannerRef` yang sudah ada `apar-scanner-dialog.tsx:21 scannerStopRef` + `apar-scanner.tsx:78 onMountStop`.
- `Coba lagi` dalam gesture yang sama `await query` (1 microtask masih dalam ~1s activation) lalu `await startCamera()` sinkron.
- Perbaiki overlap kartu `perm !== 'granted' && !showDenied` vs `showDenied || perm==='denied'` agar tidak double.
- Pertahankan secure guard `isSecureContext` + `mediaDevices` + fallback `getCameras last device` + hybrid mapper.

Out of scope: `firebase.rules/indexes`, Storage, PWA SW, NFC/GPS, CMMS, iOS PWA bug 713 sudah fallback `scanFile`.

## Users And Access

All authenticated users (choice A existing). Scanner dialog sudah `ProtectedRoute`-gated via dashboard `master-apar-tab` + field `apar-public-client`. Tidak tambah gate.

## Architecture

No new route, no new dependency (`html5-qrcode 2.3.8` tetap). Dua file ubah:

```
features/apar-management/ui/apar-scanner.tsx
  exposes startCamera ref + hybrid mapper getScannerErrorMessage

features/apar-management/ui/apar-scanner-dialog.tsx
  holds perm/showDenied + Coba lagi -> start
```

Pattern:
- `AparScanner` `useImperativeHandle` atau callback `onMountStart` mirip `onMountStop` → `scannerStartRef = useRef<() => Promise<void>>`
- Dialog `const scannerStartRef = useRef<...>(null)` diisi `onMountStart`
- `Coba lagi onClick = async () => { const s=await getCameraPermissionState(); setPerm(s); if(s!=='denied'){ setShowDenied(false); await scannerStartRef.current?.() } else setShowDenied(true) }` — satu gesture.

## Data And Lifecycle

- `getCameraPermissionState()` `globalThis navigator.permissions.query({name:"camera"})` try/catch → `granted|denied|prompt|unsupported` unknown→`prompt`.
- `startCamera` flow preservasi:
  1. `if(!window.isSecureContext) throw SecurityError` → `Kamera butuh HTTPS` + `console.error insecure context`
  2. `if(!navigator.mediaDevices?.getUserMedia) throw NotSupportedError` → `Perangkat/browser tidak mendukung kamera`
  3. `await getCameraPermissionState()` jika `denied` return `Izin kamera diblokir. Klik gembok...` early tanpa `start` (hemat activation)
  4. `new Html5Qrcode("apar-scanner").start({facingMode:"environment"}, {fps:10, qrbox:250}, onSuccess, onError)` — trigger prompt
  5. Catch `Overconstrained/ConstraintNotSatisfied/NotFound/DevicesNotFound` + `!__retried` → `Html5Qrcode.getCameras()` lastId → `start({deviceId:{exact:lastId}})` one retry.
- `scannerStartRef` diisi di `AparScanner:78 useEffect(()=>onMountStart?.(startCamera),[startCamera])` + `scannerStopRef` sudah ada stop.
- `Coba lagi` activation-preserving: `query` await 1 microtask masih dalam transient activation window (~1s web.dev), langsung `start` masih dianggap user gesture. Tidak ada `setTimeout` di antara.
- `onError` `getScannerErrorMessage` hybrid `· NotAllowedError` dsb + `console.error [APAR scanner]`.
- `useEffect([open])` reset `error/showDenied` saat open, `!open -> stop`, `permissions.onchange` listener `r.onchange = ()=>setPerm(r.state)` cleanup `null`.

## Interface Design

Shadcn Dialog `sm:max-w-lg p-6 max-h-[90vh] overflow-y-auto` tetap.
- Pre-prompt `perm!=='granted' && !showDenied` Card `bg-amber-500/5 border-amber-200` Camera `Izinkan akses kamera untuk scan QR APAR?`
- Denied `showDenied || perm==='denied'` Card `border-destructive/30 bg-destructive/5` Lock `Izin kamera diblokir` + `ol list-decimal` 4 langkah: `Klik ikon gembok di kiri URL / Setelan situs / Kamera → Izinkan / Muat ulang halaman` + `Button Coba lagi min-h-11 w-full outline` (sekarang trigger start)
- Scanner area `id=apar-scanner max-w-[320px] aspect-square mx-auto rounded-lg border overflow-hidden bg-black` persistent `hidden/block` tidak unmount (fix 986).
- Buttons `min-h-11 extend-touch-target after:-inset-3` `motion-reduce`.
- Upload fallback `Upload gambar` hidden `scanFile` tetap.

## Validation And Atomicity

- No Firestore write, only `router.push(getAparPublicPath)` setelah `parseScannedAparId` valid `^APAR-\d{3}$`.
- `Coba lagi` validate `isValidAparId` via start success, bukan pre-validate.
- Debounce 1s guard di `onSuccess` sudah ada.

## Query And Security

No `firebase/*` change. No index, no Storage, no `pwa` SW. Secure guard `isSecureContext` `localhost` allow, `http://192.168.x` → `SecurityError` with HTTPS hint.

## Verification

```bash
pnpm lint
npx tsc --noEmit
pnpm build # 19 pages, ƒ /apar/[aparId] dynamic
pnpm tsx --test features/apar-management/ui/scanner-error.test.ts features/apar-management/ui/scanner-permission.test.ts features/apar-management/lib/parse-scanned.test.ts # 11 + Coba lagi reprompt case
```

Manual:
- Fresh deny → open scanner → denied guide → click gembok Allow → `Coba lagi` → popup Allow muncul → grant → camera live → scan `APAR-001` → `/apar/APAR-001`.
- `Coba lagi` tanpa Allow → tetap `Izin diblokir` guide, tidak hang.
- `prompt` langsung `Mulai Kamera` → popup sekali.
- Close dialog mid-scan → LED off `stop().then(clear)`.
- 320px no scroll, semua `min-h-11`.

## Research Basis

Exa: StackOverflow reprompt `permissions.query` read-only vs `getUserMedia` prompt, MDN `Permissions.query` states, MDN `getUserMedia` secure context, addpipe `prompt/granted/denied` persistent, web.dev transient activation ~1s.
Context7: `Html5Qrcode.start({facingMode:"environment"}, {fps10 qrbox250}, success, error)`, `getCameras()`, `stop/clear` lifecycle.
Repo: `apar-scanner.tsx:55-66` `getCameraPermissionState`, `apar-scanner-dialog.tsx:84-95` bug overlap, `8af011d` scanner B, `a6818ba` pre-prompt.

## Delivery Order

1. Expose start ref + fix overlap + Coba lagi reprompt (single task, subagent-driven, TDD 1 new test).
