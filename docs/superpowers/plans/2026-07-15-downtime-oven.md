# Downtime Oven Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Save normalized daily DT Oven data with raw Downtime uploads and show it in Rekap Data.

**Architecture:** Parse `DT Oven` into a five-column AoA, persist one document per month in a dedicated Firestore collection, then subscribe to it as a standard Rekap Data section. Existing raw Downtime storage stays unchanged.

**Tech Stack:** Next.js, React, TypeScript, xlsx-js-style, Firebase Firestore.

## Global Constraints

- Preserve all zero daily metric values.
- Exclude `% Down Time`, P1-P5, and summary values.
- Do not alter existing raw Downtime documents.

---

### Task 1: Parse Daily DT Oven

**Files:**
- Create: `features/production-flow/model/presets/dt-oven-utils.ts`
- Test: `features/production-flow/model/presets/dt-oven-utils.test.ts`

- [ ] Write fixture workbook with daily dates and Line metric blocks.
- [ ] Verify test fails before parser exists.
- [ ] Implement `hasDtOvenSheet`, `parseDtOvenSheet`, and `buildDtOvenAoA`.
- [ ] Verify test passes.

### Task 2: Store Monthly DT Oven

**Files:**
- Create: `features/production-flow/data/downtime-oven/dt-oven-firestore.ts`

- [ ] Implement save, subscribe, get, delete, and month-list operations against `productionFlowDowntimeOven`.
- [ ] Normalize document IDs using `sanitizeMonthKey`.

### Task 3: Save From Uploads

**Files:**
- Modify: `features/production-flow/ui/components/rencana-produksi/rencana-produksi-tab.tsx`
- Modify: `features/production-flow/ui/components/rencana-produksi/rencana-produksi-preview-pane.tsx`

- [ ] Parse and save DT Oven during bundle uploads when sheet exists.
- [ ] Parse and save DT Oven during single-file uploads when sheet exists.
- [ ] Report a DT Oven write failure without masking it.

### Task 4: Show In Rekap Data

**Files:**
- Modify: `features/production-flow/ui/components/rencana-produksi/rencana-produksi-database-tab.tsx`

- [ ] Subscribe to the monthly DT Oven document.
- [ ] Add `Downtime Oven` to `OEE & Downtime`.
- [ ] Reuse standard card delete, preview, and export behavior.

### Task 5: Verify

- [ ] Run `pnpm exec tsx features/production-flow/model/presets/dt-oven-utils.test.ts`.
- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
