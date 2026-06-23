# OEE DT Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a responsive Production Flow tab that compares OEE Entry `Machine Downtime` against technical downtime `Line Stop` detail from downtime input files.

**Architecture:** Add a focused processing library that parses existing OEE Entry and Downtime saved documents, groups both sources by date-line-shift, classifies mismatches, and exports rows. Add a client tab that subscribes to the two Firestore sources, renders summary cards plus desktop/mobile views, and wire it into the dashboard Processing > Produksi group.

**Tech Stack:** Next.js App Router, React 19 client components, TypeScript strict, Tailwind CSS v4, Shadcn UI, Firebase client subscriptions, xlsx-js-style.

## Global Constraints

- Use `pnpm` commands only.
- Preserve existing Production Flow patterns and `@/` imports.
- Use `import type` for type-only imports.
- Do not add TypeScript enums; use string unions and const objects.
- Responsive UI is required: desktop table and mobile card layout.
- Verify TS changes with `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` because dashboard route/UI wiring changes.
- Do not commit unless explicitly requested by the user.

---

### Task 1: Processing Library

**Files:**
- Create: `features/production-flow/ui/lib/oee/oee-dt-comparison.ts`
- Create: `features/production-flow/ui/lib/oee/oee-dt-comparison.test.ts`

**Interfaces:**
- Consumes: `parseOeeEntrySemanticRows(aoa, monthKey?)`, `buildDowntimeProcessingRows(documents)`.
- Produces: `buildOeeDtComparison(oeeDocument, downtimeDocuments, activeLineNumbers)`, `filterOeeDtComparisonRows(rows, options)`, `buildOeeDtComparisonExportAoA(rows)`.

- [ ] Write tests for exact match, misplaced, gap, OEE-only, and DT-only statuses.
- [ ] Run ad-hoc test command and confirm it fails because the module is missing.
- [ ] Implement the grouping, classification, summary, filtering, and export functions.
- [ ] Run the ad-hoc test command and confirm it passes.

### Task 2: Responsive UI Tab

**Files:**
- Create: `features/production-flow/ui/components/oee/oee-dt-comparison-tab.tsx`

**Interfaces:**
- Consumes: `buildOeeDtComparison`, `filterOeeDtComparisonRows`, `buildOeeDtComparisonExportAoA`.
- Produces: `OeeDtComparisonTab({ projectId, reportMonthKey, activeLineNumbers })`.

- [ ] Add Firestore subscriptions for OEE Entry and Downtime with snapshot-key stale data guards.
- [ ] Render summary cards for total rows and actionable statuses.
- [ ] Add line/status filters and reset action.
- [ ] Add desktop table and mobile card list with clear status badges.
- [ ] Add CSV and Excel export using existing dashboard utilities.

### Task 3: Dashboard Wiring

**Files:**
- Modify: `features/production-flow/ui/dashboard.tsx`

**Interfaces:**
- Consumes: `OeeDtComparisonTab`.
- Produces: new Processing tab value `oee-dt-comparison` in Produksi group.

- [ ] Import the new tab.
- [ ] Add `oee-dt-comparison` to `ProcessingView`.
- [ ] Add menu item label `DT vs OEE` with compare icon.
- [ ] Insert the view after `oee-processing` in the Produksi group.
- [ ] Add conditional render for the new tab.

### Task 4: Verification

**Files:**
- Verify all modified TS/TSX files.

- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] If available, manually check mobile and desktop layouts through the local app.
