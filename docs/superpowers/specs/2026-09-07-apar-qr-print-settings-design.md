# APAR QR Print Settings Design

## Goal

Let each browser adjust and retain print scales for QR, APAR ID, serial number, and scan instruction.

## Interaction

- Gear button appears in single-label QR dialog and selected bulk-label toolbar.
- Settings dialog has four native range inputs, current numeric values, three presets, Reset, and a proportional preview.
- Values save immediately in browser localStorage under `apar-qr-print-settings-v1`; no Firestore data or per-account settings change.

## Values

| Item | Range | Default | Unit |
| --- | --- | --- | --- |
| QR | 60-150 | 130 | mm |
| APAR ID | 16-40 | 32 | pt |
| Serial number | 10-24 | 18 | pt |
| Scan instruction | 8-18 | 14 | pt |

## Boundaries

- Letter portrait, one APAR per page, printable height, and QR payload remain unchanged.
- QR print generation accepts optional settings and uses defaults if none are supplied.
- Settings are non-sensitive local UI preferences and do not synchronize across devices.

## Verification

- Unit contract verifies default and custom print CSS values.
- Run focused test, lint, TypeScript check, production build, then manual browser QA after authenticated access.
