# APAR QR Letter Print Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Print one centered, proportional APAR QR label on each Letter page.

**Architecture:** Change generated print document CSS only. Each label fills Letter printable height and forces a page break, so single and bulk documents share one layout.

**Tech Stack:** TypeScript, HTML print CSS, node:test.

## Global Constraints

- `@page` declares Letter portrait, 12mm margin.
- QR payload and label fields do not change.
- QR is 85mm; each label is one 255.4mm printable page.

---

### Task 1: Print CSS contract

**Files:**
- Modify: `features/apar-management/model/apar-rules.test.ts`
- Modify: `features/apar-management/data/qr.ts`

- [ ] Add failing assertions for `size:Letter portrait`, `width:85mm`, `min-height:255.4mm`, explicit page break, no trailing blank page, and split prevention.
- [ ] Run focused APAR test and observe assertion failure.
- [ ] Update generated print HTML/CSS so every label fills and centers in one printable page.
- [ ] Run focused test and observe pass.

### Task 2: Verify

- [ ] Run lint, TypeScript check, and production build.
- [ ] Open a generated print document in browser preview, select Save PDF, confirm each APAR is centered on its own page.
