# APAR QR Print Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist device-local scales for four APAR QR print elements and apply them to single and bulk print documents.

**Architecture:** A typed model defines defaults and range-clamping. A client dialog stores settings through existing `useLocalStorage`; both print callers pass same settings to generated print HTML.

**Tech Stack:** React 19, TypeScript, native HTML range input, localStorage, node:test.

## Global Constraints

- Store only non-sensitive UI preference under `apar-qr-print-settings-v1`.
- QR payload, Letter portrait dimensions, one label per page, and asset data do not change.
- QR range is 60-150mm; ID 16-40pt; serial 10-24pt; hint 8-18pt.

---

### Task 1: Print settings model and contract

**Files:**
- Create: `features/apar-management/model/qr-print-settings.ts`
- Modify: `features/apar-management/model/apar-rules.test.ts`
- Modify: `features/apar-management/data/qr.ts`

- [ ] Write failing assertions that default print CSS includes `130mm` QR and custom `{ qrSizeMm: 140, aparIdSizePt: 36, serialSizePt: 20, hintSizePt: 16 }` emits those four values.
- [ ] Run `pnpm exec tsx --test features/apar-management/model/apar-rules.test.ts`; expected failure because settings argument is absent.
- [ ] Add `QrPrintSettings`, `DEFAULT_QR_PRINT_SETTINGS`, and `normalizeQrPrintSettings` with numeric clamps; change `buildQrPrintHtml` and `buildQrPrintHtmlChunked` to optional `settings?: QrPrintSettings` and use normalized values in print CSS.
- [ ] Re-run focused test; expected all tests pass.

### Task 2: Persistent settings dialog and callers

**Files:**
- Create: `features/apar-management/ui/qr-print-settings-dialog.tsx`
- Modify: `features/apar-management/ui/qr-label-dialog.tsx`
- Modify: `features/apar-management/ui/master-apar-tab.tsx`

- [ ] Build dialog with DialogTitle and DialogDescription, four labelled native ranges, displayed values, Kecil/Sedang/Besar presets, Reset, and scale preview.
- [ ] Use `useLocalStorage<QrPrintSettings>("apar-qr-print-settings-v1", DEFAULT_QR_PRINT_SETTINGS)` at callers so updates persist immediately.
- [ ] Add accessible gear buttons in single QR dialog and selected bulk toolbar; pass stored settings to both print HTML builders.
- [ ] Run focused test; expected all tests pass.

### Task 3: Verify

- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] In authenticated browser session, change a slider, print single and selected bulk labels, refresh page, verify values remain.
