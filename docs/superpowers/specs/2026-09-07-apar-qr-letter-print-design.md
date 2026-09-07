# APAR QR Letter Print Design

## Goal

Print one proportional APAR QR label per Letter portrait page, centered in printable area.

## Print Layout

- Default page: Letter portrait with 12mm margins.
- Each label occupies full 255.4mm printable page height, with an 85mm QR code, APAR ID, serial number, and instruction text.
- Single and bulk print use same centered, one-label-per-page layout.
- Every label has explicit page break after it; last label does not create trailing blank page.
- Print removes screen-only dashed border; QR remains black on white with exact color adjustment.

## Boundaries

QR payload and asset data stay unchanged. Browser/printer settings can override CSS page size, but Chrome print preview defaults to the declared Letter format.

## Verification

- Contract test asserts Letter page size, 85mm QR, full printable page height, explicit page break, and split prevention.
- Run focused test, lint, TypeScript check, build, then inspect browser print preview or PDF.
