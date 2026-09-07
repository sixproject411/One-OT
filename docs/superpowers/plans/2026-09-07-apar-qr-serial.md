# APAR QR Serial Label Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Display APAR serial numbers in QR labels and public APAR card without changing QR payloads.

**Architecture:** Thread optional `serialNumber` from in-memory `AparAsset` to QR dialog and print templates. Keep QR URL based only on `aparId`; render serial as human-readable text.

**Tech Stack:** Next.js, React, TypeScript, qrcode.react, node:test.

## Global Constraints

- QR payload encodes only normalized APAR ID URL.
- Serial is display-only; missing values render `—`.
- No Firestore schema, scanner, or new dependency changes.

---

### Task 1: Print serial number

**Files:**
- Modify: `features/apar-management/model/apar-rules.test.ts:145-152`
- Modify: `features/apar-management/data/qr.ts:621-655`

**Interfaces:**
- Produces: `QrPrintAsset = { aparId: string; serialNumber?: string }`.

- [ ] Add a test that calls both print builders with `{ aparId: "01.01.01", serialNumber: "SN-123" }` and asserts `No. Seri: SN-123` exists in both HTML documents.
- [ ] Run: `pnpm exec tsx --test features/apar-management/model/apar-rules.test.ts`. Expected: fail before template change.
- [ ] Add optional serial field, escaped serial row, and print CSS.
- [ ] Run focused test. Expected: pass.

### Task 2: Display serial in QR and public UI

**Files:**
- Modify: `features/apar-management/ui/qr-label-dialog.tsx:12-79`
- Modify: `features/apar-management/ui/asset-detail-sheet.tsx:170`
- Modify: `features/apar-management/ui/master-apar-tab.tsx:60,270,302,325`
- Modify: `features/apar-management/ui/apar-public-client.tsx:65-76`

**Interfaces:**
- Consumes: optional `serialNumber` print and dialog prop.

- [ ] Pass serial from detail and master asset values to QR dialog.
- [ ] Display `No. Seri` below QR dialog ID and on public card.
- [ ] Keep fallback `—`; preserve QR payload and existing action behavior.

### Task 3: Verify

- [ ] Run: `pnpm exec tsx --test features/apar-management/model/apar-rules.test.ts`.
- [ ] Run: `pnpm lint`.
- [ ] Run: `npx tsc --noEmit`.
- [ ] Run: `pnpm build`.
