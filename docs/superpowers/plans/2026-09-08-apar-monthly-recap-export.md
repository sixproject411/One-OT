# APAR Monthly Recap Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Download a styled APAR monthly inspection recap workbook split into five area sheets.

**Architecture:** A pure APAR Excel builder maps assets and selected-month inspections into ExcelJS worksheets. Overview owns month selection and calls builder with already-subscribed assets/events.

**Tech Stack:** TypeScript, ExcelJS 4.4, React 19, node:test.

## Global Constraints

- No new dependency, Firestore write, migration, or rule change.
- Five sheets follow APAR area values exactly.
- One row per asset; use latest inspection only within selected month.
- Layout matches supplied APAR recap workbook and leaves manual fields blank.

---

### Task 1: Mapping Contract

**Files:**
- Create: `features/apar-management/data/rekap-excel.test.ts`
- Create: `features/apar-management/data/rekap-excel.ts`

- [ ] Add failing tests for selected-month inspection choice, `V`/blank checklist mapping, raw PSI mapping, empty fallback, and all area sheets.
- [ ] Run `pnpm exec tsx --test features/apar-management/data/rekap-excel.test.ts`; expected RED because builder does not exist.
- [ ] Implement pure mapping helpers and rerun test GREEN.

### Task 2: Workbook Layout

**Files:**
- Modify: `features/apar-management/data/rekap-excel.ts`

- [ ] Dynamically import ExcelJS, write five sheets, merges, headers, formulas, styles, footer, print area, fit-to-page, and browser blob download.
- [ ] Extend test to inspect generated workbook sheet names and key cells.

### Task 3: Overview Download Action

**Files:**
- Modify: `features/apar-management/ui/overview-tab.tsx`

- [ ] Add month picker and disabled loading download action after overview subscriptions finish.
- [ ] Show Sonner success/error feedback and prevent export when no assets exist.

### Task 4: Verify

- [ ] Run focused tests, `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, and `git diff --check`.
- [ ] Compare generated workbook manually with supplied template in Excel or LibreOffice.
