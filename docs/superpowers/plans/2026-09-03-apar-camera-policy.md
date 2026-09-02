# APAR Camera Policy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow same-origin APAR camera scans while retaining restrictive browser policies for unrelated sensitive APIs.

**Architecture:** Change global Next.js `Permissions-Policy` from deny-all camera access to same-origin camera access. Keep scanner requests in `Html5Qrcode.start()` and update dialog error state so browser-level denials preserve instructions.

**Tech Stack:** Next.js 16.1.3, React 19.2.3, TypeScript strict, html5-qrcode 2.3.8, node:test.

## Global Constraints

- Use `pnpm`; do not add dependencies.
- Do not change Firebase rules, indexes, Storage, QR payload, or route authentication.
- Keep microphone, geolocation, payment, and USB denied.
- Verify with focused tests, `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.

---

### Task 1: Permit Same-Origin Camera Access

**Files:**
- Create: `next-config.test.ts`
- Modify: `next.config.ts:21-24`

- [ ] Write a failing node:test assertion that `next.config.ts` contains `camera=(self)` and does not contain `camera=()`.
- [ ] Run `pnpm tsx --test next-config.test.ts`; expected failure: `camera=(self)` missing.
- [ ] Change only camera directive to `camera=(self)` and keep the other directives denied.
- [ ] Run `pnpm tsx --test next-config.test.ts`; expected pass.

### Task 2: Preserve Denied-Camera Guidance

**Files:**
- Modify: `features/apar-management/ui/apar-scanner-dialog.tsx:55-58`
- Test: `features/apar-management/ui/scanner-error.test.ts`

- [ ] Add failing test that the NotAllowedError message contains `diblokir`.
- [ ] Run `pnpm tsx --test features/apar-management/ui/scanner-error.test.ts`; expected failure.
- [ ] Update only NotAllowedError copy to include `diblokir`, allowing existing dialog error handling to retain the guide.
- [ ] Run focused scanner tests.

### Task 3: Verify

- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] Run `curl -I http://localhost:3113/apar/APAR-001` and confirm `Permissions-Policy` includes `camera=(self)`.
