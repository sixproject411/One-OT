# APAR Scanner Error Detail Design

**Status:** Approved — Opsi 1 best practice hybrid. Ready for plan.

**Feature ID:** `apar-management` scanner error detail

**Purpose:** Ubah `Gagal memulai kamera` generik jadi pesan Indonesian actionable + kode kecil `· Name: message` + auto-fallback kamera belakang, tanpa bocorkan raw error penuh ke user lapangan.

## Scope

Current `features/apar-management/ui/apar-scanner.tsx:42-48` map hanya 3 `name` (`NotAllowed/NotFound/NotReadable`) else generik `Gagal memulai kamera` tanpa `message`/`constraint`/`console.error`. `apar-scanner-dialog.tsx:20` tidak clear `error` saat `open` true atau sukses, dan tidak `stopCamera` saat `open false` sehingga LED bocor. `scanFile` catch generik. Belum cek `isSecureContext`/`mediaDevices` belum ada auto-fallback `facingMode` → `deviceId` untuk desktop tanpa belakang.

In scope:
- Mapper 8 `name` + legacy Chrome alias + `string` error parse + `error.message`/`constraint` + `console.error`.
- Guard `!mediaDevices` + `!isSecureContext` → `SecurityError` pesan HTTPS.
- Auto-fallback sekali `Overconstrained/NotFound/ConstraintNotSatisfied` → `getCameras()` last `deviceId` retry.
- Lifecycle `setError(null)` on open/success + `stop` on `open false` + existing unmount.
- `scanFile` detail.

Out of scope: `firebase.rules/indexes`, Storage, PWA, NFC/GPS, CMMS, QR payload, PWA 713 selain fallback upload sudah ada.

## Users And Access

Semua authenticated users (pilihan A) pakai scanner. Error detail tidak ubah auth, tetap `ProtectedRoute` master/field. Pesan tetap Indonesian, raw detail hanya log.

## Architecture

2 file ubah, 1 helper test tambah:

```
features/apar-management/ui/apar-scanner.tsx
  startCamera — guard isSecureContext/mediaDevices, mapper 8 name, console.error, Overconstrained fallback getCameras
  onFile — mapper QR tidak valid + message

features/apar-management/ui/apar-scanner-dialog.tsx
  useEffect([open]) clear error, stopCamera on !open, parse tetap
```

No new route, no new dependency, keep `html5-qrcode 2.3.8` + `qrcode.react 4.2.0`, `pnpm` only, `dynamic ssr:false`, persistent `hidden/block`.

## Data And Lifecycle

- Error type: `DOMException` `OverconstrainedError` punya `constraint: string`, legacy Chrome `DevicesNotFoundError|PermissionDeniedError|TrackStartError|ConstraintNotSatisfiedError` alias.
- Parse: `function getErrName(err: unknown): string { if(typeof err==="string") { const m=err.match(/(NotAllowed|NotFound|NotReadable|Overconstrained|Security|Abort|NotSupported|TypeError|DevicesNotFound|PermissionDenied|TrackStart|ConstraintNotSatisfied)Error/); return m?m[1]+"Error": "UnknownError" } return (err as any)?.name ?? "UnknownError" }` + `message = (err as any)?.message ?? String(err)`
- Mapper: `if (!navigator.mediaDevices?.getUserMedia) → Perangkat/browser tidak mendukung kamera.`
  `if (!window.isSecureContext) → Kamera butuh HTTPS atau localhost. Buka via https://host`
  `NotAllowedError|PermissionDeniedError|PermissionDismissedError → Izin kamera ditolak. Aktifkan di Pengaturan > Privasi > Kamera. · NotAllowedError`
  `NotFoundError|DevicesNotFoundError → Tidak ada kamera ditemukan. Gunakan Upload gambar. · NotFoundError`
  `NotReadableError|TrackStartError → Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain. · NotReadableError`
  `OverconstrainedError|ConstraintNotSatisfiedError → Kamera belakang tidak cocok (${constraint||"facingMode"}). ${fallback? "Mencoba kamera lain...":"Gunakan Upload gambar."} · OverconstrainedError`
  `SecurityError → Butuh HTTPS. Buka via https:// · SecurityError`
  `AbortError → Kamera dibatalkan. Coba lagi.`
  `NotSupportedError/TypeError → Browser tidak mendukung kamera.`
  `else → Gagal memulai kamera · ${name}: ${message}` — semua `console.error("[APAR scanner]", err)`
- Fallback: `try start({facingMode:"environment"}) catch e if Overconstrained|NotFound|ConstraintNotSatisfied then cameras=await Html5Qrcode.getCameras(); if(cameras.length){ id=cameras[cameras.length-1].id; await start({deviceId:{exact:id}}) return } throw e` — hanya 1 retry, tidak di happy path hindari Samsung S7 `NotReadableError` (#483).
- Lifecycle: `apar-scanner-dialog.tsx` `const scannerRef` lift atau prop `stopRef`; simpler `useEffect(()=>{ if(!open) setError(null) },[open])` dan `useEffect(()=>{ if(!open) stopCameraRef.current?.() },[open])` via callback ref. Already `useEffect unmount` keep. `onScanned` sukses `setError(null)`.
- `scanFile`: `catch(e) { const n=getErrName(e); onError(`QR tidak valid pada gambar · ${n}`); console.error(e) }` + `finally e.target.value=""`.

## Interface Design

- `DialogContent sm:max-w-lg overflow-hidden p-6 max-h-[90vh] overflow-y-auto` tetap, `DialogTitle Scan QR APAR`, error `<p rounded-md border-destructive/30 bg-destructive/10 p-3 text-sm>` tampilkan `message` hybrid, tidak tampilkan stack.
- Buttons `min-h-11 extend-touch-target` tetap, `max-w-[320px] aspect-square` preview tetap, upload `Input file accept=image/* min-h-11` tetap, prompt Indonesian.
- 320px no scroll, 44px, `motion-reduce`, `overflow-x-auto` table tetap.

## Validation And Atomicity

- No Firestore write.
- Validate `isValidAparId` tetap di dialog `parseScannedAparId`, scanner hanya `onScanned(text)`.
- Debounce `runningRef` tetap cegah double `start`.

## Query And Security

No `firebase/*` change, no new index, no Storage. `isSecureContext` check cegah `TypeError mediaDevices undefined` di HTTP.

## Verification

```bash
pnpm lint
npx tsc --noEmit
pnpm build
pnpm tsx --test features/apar-management/lib/parse-scanned.test.ts features/apar-management/ui/scanner-error.test.ts
```

Manual 7 kasus:
- `https://localhost:3113` → kamera jalan.
- `http://192.168.x:3113` → `Butuh HTTPS` segera.
- Desktop tanpa belakang `Overconstrained` → auto fallback `deviceId` jalan atau `Tidak ada kamera` + upload.
- Permission deny → `Izin ditolak` + upload.
- Kamera sibuk (buka 2 tab) → `sedang dipakai`.
- Upload screenshot QR → `APAR-001` navigate.
- Dialog close mid-scan → LED off.

## Research Basis

Context7: `Html5Qrcode.start(cameraIdOrConfig, {fps,qrbox})`, `getCameras(): Promise<{id,label}[]>`, `stop()/clear()`, `facingMode environment/user exact` throws `OverconstrainedError`.
Exa MDN: `getUserMedia` secure context only `HTTPS/file/localhost`, `navigator.mediaDevices undefined` insecure, Errors: `NotAllowedError, NotFoundError, NotReadableError, OverconstrainedError (constraint), SecurityError, AbortError, TypeError, NotSupportedError` + legacy `DevicesNotFoundError, PermissionDeniedError, TrackStartError, ConstraintNotSatisfiedError`.
Exa issues: #164 `environment` fail → `getCameras last device`, #483/764 `NotReadableError` start cepat + busy, #619 `localhost ok http fail NotAllowedError`, #1044 iframe sandbox.

## Delivery Order

1. Mapper + guard + fallback + lifecycle + scanFile detail + tests.
2. Verifikasi lint/tsc/build + manual 7 kasus.

