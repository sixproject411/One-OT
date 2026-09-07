# App Icons and Manifest Design

## Goal

Add OT Group visual identity assets and a typed web manifest. Scope stops at icons and manifest metadata; no service worker, offline cache, install button, or install-flow UI.

## Source and Rights

- Source artwork: `docs/logo/OT_Group_(2022).svg`.
- Origin: https://commons.wikimedia.org/wiki/File:OT_Group_%282022%29.svg.
- Commons labels artwork `PD-textlogo`; OT Group trademark still applies.
- Use is internal OT-UPA factory portal branding.

## Icon Design

Use approved option A. Every PNG has opaque white `#ffffff` background with original navy `#17335A` and orange `#F3A325` logo centered.

- Standard icons use 18% canvas inset.
- Maskable icon uses 30% canvas inset, retaining mark inside circular 80% safe zone.
- Apple icon uses standard composition at 180px.
- Browser favicon uses original SVG through Next.js file metadata.

## Assets

Create:

- `public/icons/icon-192.png` at 192x192, `purpose: "any"`.
- `public/icons/icon-512.png` at 512x512, `purpose: "any"`.
- `public/icons/icon-maskable-512.png` at 512x512, `purpose: "maskable"`.
- `public/icons/apple-touch-icon-180.png` at 180x180.
- `app/icon.svg`, copied from approved source artwork for Next.js favicon convention.

## Manifest

`app/manifest.ts` returns `MetadataRoute.Manifest`, served by Next.js at `/manifest.webmanifest`.

- Name: `OT-UPA Insight - PT Ultra Prima Abadi`.
- Short name: `OT-UPA`.
- Language: `id-ID`.
- Start URL and ID: `/`.
- Display: `standalone`.
- Theme: `#17335A`; background: `#ffffff`.
- Categories: `business`, `productivity`.
- Reference standard and maskable PNG files with correct MIME types, dimensions, and purposes.

## Root Metadata

`app/layout.tsx` references `/manifest.webmanifest`, standard PNG icons, SVG favicon, and Apple touch icon. Existing Open Graph and light/dark viewport colors remain unchanged.

## Verification

- Inspect all generated PNG dimensions, mode, and opaque backgrounds with Pillow.
- Confirm SVG source and all referenced paths exist.
- Run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.
- Start app and verify `/manifest.webmanifest` resolves with manifest JSON and each icon URL resolves.
