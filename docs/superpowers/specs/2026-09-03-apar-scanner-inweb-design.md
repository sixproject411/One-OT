# APAR In-Web Scanner Design

**Status:** Approved — ready for plan. Enables native camera + in-web scanning together.

**Feature ID:** `apar-management` scanner dialog

**Purpose:** Let field workers scan APAR QR from native OS camera `https://host/apar/APAR-001` and from in-web `html5-qrcode` camera + image upload fallback inside same app, without DOM conflicts or camera leaks.

## Scope

Current MVP uses native camera only via canonical `buildAparQrUrl` + `qrcode.react` preview. No `html5-qrcode` runtime exists (grep zero). PWA iOS `Add to Home Screen` has known WebKit bug `713` where camera may not appear.

In scope:
- Shared `AparScannerDialog` `dynamic ssr:false` used in 2 places: `master-apar-tab` toolbar `Scan QR` and `apar-public-client` field card.
- Camera live `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` + `scanFile` fallback hidden div, torch if supported.
- Lifecycle `scannerRef` + `scannerRunningRef` flag, `stop().then(clear)` on success/close/unmount, container always mounted `hidden/block` not conditional unmount (fix Exa 986 duplicate).
- Parse `new URL(text).pathname` ` /apar/(APAR-\d{3})` or plain `^APAR-\d{3}$` via `normalizeAparId/isValidAparId`, then `router.push(getAparPublicPath)` else toast `QR tidak valid`.
- Permissions `NotAllowedError` `Izin kamera ditolak`, `NotFoundError` `Perangkat tanpa kamera`, `NotReadableError` handled, HTTPS `localhost` ok.

Out of scope: `firebase.rules/indexes`, Storage, PWA service-worker, NFC/GPS, CMMS.

## Users And Access

All authenticated users (choice A) may open scanner. `ProtectedRoute` already gates dashboard and field route. Scanner itself checks `actor` before push but does not gate open.

## Architecture

No new route. One dialog shared:

```
features/apar-management/ui/apar-scanner-dialog.tsx
  dynamic loader features/apar-management/ui/apar-scanner.tsx ssr:false
  Html5Qrcode low-level
  props {open, onOpenChange, onScanned: (aparId)=>void}

features/apar-management/ui/apar-scanner.tsx (client, dynamic)
  div id=apar-scanner (persistent)
  div id=qr-scanner-hidden (hidden scanFile)
```

Usages:
- `master-apar-tab.tsx:180` toolbar add `Button Scan QR QrCode min-h-11` next to `Tambah APAR` opens dialog -> onScanned `router.push(/apar/ID)` + `setSelectedAsset` detail.
- `apar-public-client.tsx:73` field card add `Scan QR` alongside 3 large buttons (or replace one if space) opens same dialog.

Dependency: `pnpm add html5-qrcode` 230KB, keep `qrcode.react 4.2.0` for generation.

## Data And Lifecycle

- Import `await import("html5-qrcode")` only when dialog opens, avoids SSR `navigator not defined`.
- `const scannerRef = useRef<Html5Qrcode|null>(null)` `scannerRunningRef = useRef(false)`
- `start` after `Html5Qrcode.getCameras()` optional enumerate; else `facingMode:"environment"`; `qrbox 250` `fps 10` balance.
- `scanner.start(... , (decodedText)=>{ if(!scannerRunningRef.current) return; scannerRunningRef.current=false; scanner.stop().then(()=>scanner.clear()).then(()=>{onScanned(parsed); onClose()}) }, ()=>{})` prevents double stop.
- `stopCamera` `if(scannerRef.current && scannerRunningRef.current) {scannerRunningRef.current=false; await scannerRef.current.stop(); scannerRef.current.clear();}`
- `useEffect(()=>{return()=>{ if(scannerRunningRef.current) stop }},[])` cleanup on unmount/navigate.
- `scanFile` path: `new Html5Qrcode("qr-scanner-hidden")` `scanFile(file,true).then(decoded=>onScanned)`.
- Parse: `function parseScanned(text:string): string|null { try{ const u=new URL(text); const m=u.pathname.match(/\/apar\/(APAR-\d{3})/i); if(m) return normalizeAparId(m[1]) }catch{}; const n=normalizeAparId(text); return isValidAparId(n)?n:null }`

## Interface Design

Shell Shadcn `Dialog` `sm:max-w-lg overflow-hidden` `DialogTitle Scanner QR APAR`, `DialogDescription` hidden.
- `DialogContent` `p-0` or `p-6` with `div id=apar-scanner` `hidden/block` `aspect-square max-w-[320px] mx-auto rounded-lg border overflow-hidden bg-black` + prompt `Ketuk untuk mulai kamera` `Button min-h-11` separate element not inside feed.
- Toggle `Kamera / Upload gambar` `Tabs` `min-h-11`, upload zone `Input type=file accept=image/*` `min-h-11`, torch button if `getRunningTrackCapabilities().torch`.
- Result hint `Arahkan ke QR APAR-001`, error toast `QR tidak valid` `Izin kamera ditolak. Aktifkan di Settings > Safari > Camera`.
- All buttons `min-h-11`, `extend-touch-target after:-inset-3` for icon, `motion-reduce`.
- HTTPS required, `localhost` allowed.

## Validation And Atomicity

- No Firestore write. Only navigation. No transaction.
- Parse validates `^APAR-\d{3}$`, normalizes `trim+toUpperCase`.
- Debounce success 1s `Date.now()` guard.

## Query And Security

No `firebase/*` change. No new index. No Storage.

## Verification

```bash
pnpm lint
npx tsc --noEmit
pnpm build
pnpm tsx --test features/apar-management/ui/apar-public-route.test.ts
```

Manual:
- Desktop Chrome `Scan QR` -> camera prompt allow -> scan `APAR-001` -> push `/apar/APAR-001`.
- Deny -> toast + show upload fallback -> pick screenshot QR -> success.
- iOS Safari + PWA `Add to Home Screen` -> scanFile fallback works when camera fails `713`.
- Navigate away while scanning -> camera indicator off, no `Node.removeChild` error, no duplicate scanner on return.
- 320px no scroll, all controls 44px, Torch toggle.

## Research Basis

Context7: `Html5Qrcode.start/stop/clear`, `facingMode environment`, `qrbox`, `fps`, `getCameras`.
Exa: `never unmount container`, `ref flag`, `cleanup on unmount`, `dynamic import`, `scanFile hidden div`, `HTTPS`, `rememberLastUsedCamera`, `scanApp 230KB`, PWA iOS bug `713`, `duplicate initialization 986`.
Repo: `data/qr.ts` canonical, `qr-label-dialog.tsx` preview, `master-apar-tab.tsx` bulk, `dashboard.tsx` tabs, `dialog.tsx` base, `app/apar/[aparId]/page.tsx` guard.

## Delivery Order

1. Scanner loader + dialog + lifecycle + parse + fallback.
2. Integration master toolbar + field card + navigation.

