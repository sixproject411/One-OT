# APAR Five-Item Checklist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace APAR checklist with five required field checks.

**Architecture:** Constants define canonical keys and labels. Explicit Zod object validation defines required inspection values. Existing generic types, result derivation, forms, transactions, and finding display consume those values without new logic.

**Tech Stack:** TypeScript, Zod, Firebase Firestore client SDK, node:test.

## Global Constraints

- Keys exactly: `cylinder`, `lever`, `hose`, `safetyLock`, `nozzle`.
- Labels exactly: Tabung, Tuas, Selang, Kunci Pengaman, Corong.
- Values remain `OK` and `N.OK`.
- No migration or legacy fallback: APAR data has not been created.
- Do not change transaction semantics, Firestore paths, or QR behavior.

---

### Task 1: Establish Validation Contract

**Files:**
- Modify: `features/apar-management/model/apar-rules.test.ts:11-22`
- Modify: `features/apar-management/data/apar-firestore.test.ts:27-38`

- [ ] Replace each `allOkChecklist` fixture with five target keys and values `OK`.
- [ ] Add an inspection schema assertion that a ten-key legacy payload does not validate.
- [ ] Run `pnpm exec tsx --test features/apar-management/model/apar-rules.test.ts` and confirm failure because existing schema requires old keys.

### Task 2: Implement Canonical Checklist

**Files:**
- Modify: `features/apar-management/model/constants.ts:3-27`
- Modify: `features/apar-management/model/schema.ts:43-54`

- [ ] Replace keys and labels with five target values.
- [ ] Replace explicit schema fields with exactly five target keys, each `z.enum(APAR_RESULTS)`.
- [ ] Run focused rules test and confirm pass.

### Task 3: Keep Documentation Accurate

**Files:**
- Modify: `features/apar-management/README.md:26-43,71,184`
- Modify: `features/apar-management/AGENTS.md:12,32`

- [ ] Replace ten-item checklist table and stale examples with five valid values.
- [ ] Remove stale `pressureGauge` references while preserving optional PSI behavior.

### Task 4: Verify

- [ ] Run `pnpm exec tsx --test features/apar-management/model/apar-rules.test.ts`.
- [ ] Run Firestore emulator test when emulator is available: `pnpm exec tsx --test features/apar-management/data/apar-firestore.test.ts`.
- [ ] Run `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, and `git diff --check`.
