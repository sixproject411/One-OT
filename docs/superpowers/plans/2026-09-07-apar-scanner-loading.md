# APAR Scanner Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make APAR camera startup visible and race-safe.

**Architecture:** Keep `Html5Qrcode` instance and startup cancellation in refs; use React state only for visible loading/running controls. Render a spinner in both start button and preview overlay.

**Tech Stack:** React 19, TypeScript strict, `html5-qrcode`, Lucide, Tailwind.

## Global Constraints

- Do not change camera constraints, scanner error strings, or upload scanning behavior.
- Do not permit Stop or upload while `Html5Qrcode.start()` awaits.
- Do not add dependencies.

---

### Task 1: Add Scanner State Contract

**Files:**
- Modify: `features/apar-management/ui/scanner-permission.test.ts`
- Modify: `features/apar-management/ui/apar-scanner.tsx`

**Interfaces:**
- Produce `getScannerControlState(starting: boolean, running: boolean): { canStart: boolean; canStop: boolean; canUpload: boolean }`.

- [ ] **Step 1: Write failing test**

```ts
assert.deepEqual(getScannerControlState(true, false), { canStart: false, canStop: false, canUpload: false })
assert.deepEqual(getScannerControlState(false, true), { canStart: false, canStop: true, canUpload: true })
assert.deepEqual(getScannerControlState(false, false), { canStart: true, canStop: false, canUpload: true })
```

- [ ] **Step 2: Run test red**

Run: `pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts`

Expected: missing export.

- [ ] **Step 3: Implement helper and use it in controls**

Add helper, loading state overlay, and running state. On unmount set cancellation ref; after `start()` resolves, stop and clear scanner if cancelled.

- [ ] **Step 4: Run test green**

Run: `pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts`

Expected: exit 0.

### Task 2: Verify Scanner Delivery

**Files:**
- Verify: `features/apar-management/ui/apar-scanner.tsx`

- [ ] **Step 1: Run scanner tests**

Run: `pnpm tsx --test features/apar-management/ui/scanner-permission.test.ts features/apar-management/ui/scanner-error.test.ts`

- [ ] **Step 2: Run project checks**

Run: `pnpm lint && npx tsc --noEmit && pnpm build`
