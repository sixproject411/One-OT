# Shell PWA Design

## Goal

Make OT-UPA Insight installable with an asset-only service worker. Application data remains online-only; no Firestore persistence, queued writes, background sync, or service worker dependency.

## Constraints

- Use existing `app/manifest.ts` and OT Group icon assets.
- Do not cache Firebase, Sentry, API, RSC, Flight, navigation, or authenticated page responses.
- Cache only static Next build assets and public identity files.
- Avoid new production dependencies and keep Turbopack build unchanged.
- Install affordance lives in dashboard header beside `ConnectionIndicator`.

## Service Worker

`public/sw.js` uses cache name `ot-upa-insight-v1`.

- Install preloads `/offline`, manifest, favicon, SVG, and four icon PNG files.
- Activate removes caches with other names, calls `skipWaiting`, then claims clients.
- Requests outside same origin and all non-GET requests bypass service worker.
- Next RSC/Flight requests (`text/x-component`, `RSC`, `Next-Router-State-Tree`, `/_next/data/`) and `/api/` are network-only.
- Navigation requests are network-only; on network failure they return cached `/offline` or inline offline HTML. They are never cached, preventing redirect and auth payload poisoning.
- `/_next/static/` is cache-first.
- Manifest, favicon, SVG, and `/icons/` are stale-while-revalidate.
- Other requests are network-only.

`next.config.ts` serves `/sw.js` with JavaScript content type and no-cache response headers, ahead of its catch-all header rule.

## Offline Route

`app/offline/page.tsx` is top-level, outside dashboard guard. It shows an Indonesian offline card and a reload button. It does not imply data is available offline.

## Registration and Install UI

`PwaRegister` registers `/sw.js` after `load` only in production, using `updateViaCache: "none"`.

`usePwaInstall` owns one browser-global store for `beforeinstallprompt`, `appinstalled`, standalone media query, and iOS detection. `PwaInstallButton` is hidden before client initialization and after install/standalone. Android-capable browsers receive native prompt; iOS receives an existing Dialog primitive with Share then Add to Home Screen steps.

## Verification

- Contract tests assert cache exclusions, route fallback, install metadata, and static asset paths.
- `pnpm lint`, `npx tsc --noEmit`, `pnpm build` pass.
- Production server confirms `/sw.js` 200 with no-cache headers and `/offline` 200.
- User manually confirms install prompt, installed state, and offline fallback.
