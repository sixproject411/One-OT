# APAR QR Dialog Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent QR dialog action overflow while retaining clear action hierarchy.

**Architecture:** Replace responsive horizontal action row with fixed two-column button grid. Keep actions full-width; dismiss spans final row.

**Tech Stack:** React 19, Tailwind CSS.

## Global Constraints

- Do not change QR generation, PNG export, print settings, or action handlers.
- Dialog must remain usable at 360px viewport width.

---

### Task 1: Action Grid

**Files:**
- Modify: `features/apar-management/ui/qr-label-dialog.tsx`

- [ ] Replace `flex flex-col-reverse ... sm:flex-row` action container with `grid grid-cols-2 gap-2`.
- [ ] Make Pengaturan, Cetak, Download SVG, and Download PNG each `w-full`; make Tutup `col-span-2 w-full` final action.
- [ ] Run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.
- [ ] Verify authenticated browser dialog at 360px and desktop has no horizontal overflow.
