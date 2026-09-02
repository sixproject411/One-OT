# APAR Scanner Permission Prompt Design

**Status:** Approved — Opsi A best practice. Ready for plan.

**Feature ID:** `apar-management` permission prompt

**Purpose:** Pastikan `NotAllowedError` tanpa prompt tidak terjadi; minta izin kamera hanya setelah pre-prompt edukasi dan dalam transient user activation, bedakan `prompt/granted/denied` via Permissions API, dan pandu unlock via gembok.

## Scope

Current `apar-scanner.tsx:30 isSecureContext` + `mediaDevices` guard + 8-name mapper `5f96c9b` + fallback `getCameras` last device `ed1d9fe` sudah bagus, tapi di `http://localhost:3113` user tetap lihat `Izin kamera ditolak · NotAllowedError` tanpa browser prompt. Akar: `localhost` secure, tapi `permissionState === 'denied'` tersimpan (pernah Block) → browser langsung `NotAllowedError` tanpa prompt; atau `start` dipanggil setelah `await` panjang di luar activation window; atau OS block. Belum ada `navigator.permissions.query({name:'camera'})` pre-check, belum pre-prompt edukasi (web.dev 77% tanpa sinyal → 12% allow, setelah interaction → 30%), belum guide `gembok → Setelan situs → Izinkan → Muat ulang`, belum `r.onchange` listener.

In scope:
- Pre-prompt card edukasi sebelum `getUserMedia`.
- `getCameraPermissionState()` helper + `permissionState` + `onchange`.
- Activation-preserving `start` langsung setelah query microtask.
- Guide `denied` dengan langkah Chrome + tombol `Coba lagi`.
- `isSecureContext`/`mediaDevices` tetap + mapper hybrid + `console.error`.

Out of scope: `firebase.rules/indexes`, Storage, PWA 713 selain upload fallback sudah ada, NFC/GPS, CMMS, QR payload.

## Users And Access

Semua authenticated users (A) boleh buka scanner. `ProtectedRoute` tetap gate. Permission check client-only, tidak sentuh Firestore.

## Architecture

2 file ubah, 1 helper test tambah, no new route/dependency:

```
features/apar-management/ui/apar-scanner.tsx
  getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'>
  permissionState state + useEffect query + onchange
  startCamera — guard isSecureContext/mediaDevices, query state, branch denied→guide else start({facingMode:"environment"}) synchronously, fallback getCameras last device

features/apar-management/ui/apar-scanner-dialog.tsx
  pre-prompt Card (Camera icon + judul + deskripsi + Lanjut/Upload) show when state !== 'granted'
  denied guide Card (gembok steps + Coba lagi + Upload)
  error display hybrid · Name
```

Keep `html5-qrcode 2.3.8` + `qrcode.react 4.2.0`, `pnpm` only, `dynamic ssr:false`, persistent `hidden/block`, `stop/clear`.

## Data And Lifecycle

- Permission descriptor: `navigator.permissions.query({name:'camera' as PermissionName})` — try/catch → `'prompt'` fallback Safari unsupported. Return `'granted'|'denied'|'prompt'|'unsupported'`. Add `r.onchange = ()=>setState(r.state)` + cleanup `r.onchange=null`.
- Pre-prompt UI: if `open && permissionState !== 'granted'` show `<Card border bg-muted/20 p-3><Camera/> <p>I izinkan akses kamera...><Button min-h-11 Lanjut onClick={startCamera}> + <Upload/></Card>` else show `Mulai Kamera` directly. `Lanjut` is same as `Mulai Kamera` but with edukasi.
- Flow `startCamera` (user gesture):
  ```
  const state = await getCameraPermissionState() // microtask, still within activation ~1s
  if (state === 'denied') { onError("Izin kamera diblokir. Klik gembok di address bar → Setelan situs → Izinkan Kamera → Muat ulang. · NotAllowedError"); setShowDeniedGuide(true); return }
  // else prompt/granted/unsupported
  try { await scanner.start({facingMode:"environment"}, {fps:10, qrbox:250}, ...) }
  catch(e) { mapped = getScannerErrorMessage(e); if Overconstrained/NotFound → getCameras fallback once; else onError(mapped) }
  ```
- `isSecureContext` guard tetap pertama: `if (!window.isSecureContext) → Kamera butuh HTTPS atau localhost` sebelum query, karena insecure `permissions.query` juga fail.
- `mediaDevices?.getUserMedia` guard tetap.
- Lifecycle: `useEffect([open]) setError(null) setShowDeniedGuide(false)` + `!open → stopCamera` via ref tetap, plus `permissionState` re-query on open.
- `scanFile` tidak butuh permission, tetap hidden fallback.

## Interface Design

- `DialogContent sm:max-w-lg overflow-hidden p-6 max-h-[90vh] overflow-y-auto` tetap.
- Pre-prompt `Card` `flex gap-3 p-3 rounded-lg border bg-amber-500/5 border-amber-200` icon `Camera 5` `text-amber-700`, title `Izinkan akses kamera untuk scan QR APAR?` `text-sm font-medium`, desc `Aplikasi hanya pakai kamera saat scan.` `text-xs text-muted-foreground`, actions `Button min-h-11 Lanjut` + `variant outline Upload gambar`.
- Denied guide `Card border-destructive/30 bg-destructive/5 p-3` title `Izin kamera diblokir` + langkah `1. Klik ikon gembok di kiri URL → 2. Setelan situs → 3. Kamera → Izinkan → 4. Muat ulang halaman` ordered list `text-sm`, tombol `Coba lagi min-h-11` re-query + `Mulai Kamera` disabled until `prompt`.
- Error `p rounded-md border-destructive/30 bg-destructive/10 p-3 text-sm` hybrid `Izin kamera ditolak... · NotAllowedError` tetap.
- All `min-h-11`, `extend-touch-target after:-inset-3`, `max-w-[320px] aspect-square` scanner, 320px no scroll.

## Validation And Atomicity

- No Firestore.
- Validate via Permissions API only; no `Permissions.request()` (not supported).
- Debounce via `runningRef`.

## Query And Security

No `firebase/*` change. No new index. Secure context check cegah `SecurityError`.

## Verification

```bash
pnpm lint
npx tsc --noEmit
pnpm build
pnpm tsx --test features/apar-management/ui/scanner-error.test.ts features/apar-management/ui/scanner-permission.test.ts features/apar-management/lib/parse-scanned.test.ts
```

Manual `http://localhost:3113`:
- Fresh profile `prompt` → open dialog → pre-prompt → Lanjut → browser prompt → Allow → scan `APAR-001` → `/apar/APAR-001`.
- Block → re-open → denied guide → klik gembok Allow → Coba lagi → scan sukses.
- `http://192.168.x` → `Butuh HTTPS` tanpa prompt.
- Desktop tanpa belakang → Overconstrained fallback atau Upload.
- Close mid-scan → LED off.

## Research Basis

Context7: `Html5Qrcode.start({facingMode})`, `getCameras()`, `stop/clear`, `getUserMedia secure context`.
Exa web.dev: Ask after user interaction + context → 30% allow vs 12%, pre-prompt before `getUserMedia`, `permissions.query({name:'camera'})` `granted/denied/prompt`, help recover from blocked via `locked icon → Site settings`, avoid bombard `denied`.
MDN: `getUserMedia` secure context `https/file/localhost`, `Permissions query` `camera`, `OverconstrainedError.constraint`, `NotAllowedError` denied/persistent.
StackOverflow #15993581: `permissions.query` detect `denied` before `getUserMedia`, guide `lock icon`.
Repo: `apar-scanner.tsx:30 isSecureContext`, `apar-scanner-dialog.tsx:21 error clear`, `package.json html5-qrcode 2.3.8`.

## Delivery Order

1. Pre-prompt + Permissions API + activation-preserving start + guide.
2. Verifikasi lint/tsc/build + manual 5 kasus.

