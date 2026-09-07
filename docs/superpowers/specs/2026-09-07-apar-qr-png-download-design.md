# APAR QR PNG Download Design

## Goal

Provide a print-ready PNG download for single APAR QR labels without changing SVG export or print output.

## Design

- QR dialog renders existing SVG preview plus an off-screen `QRCodeCanvas` at 2048px.
- PNG download calls `canvas.toBlob("image/png")`, downloads `{aparId}-qr.png`, and releases Blob URL.
- PNG uses same value, error correction Q, four-module margin, black foreground, and white background as SVG.

## Boundaries

- Single-label only. Bulk PNG archive requires ZIP dependency and is out of scope.
- No new dependency or backend/data-model change.
- Canvas API requires browser QA; node:test has no DOM canvas implementation.

## Verification

- Run lint, TypeScript check, production build.
- In authenticated browser: download PNG, inspect dimensions, and scan resulting PNG with APAR scanner.
