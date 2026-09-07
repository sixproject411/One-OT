# APAR QR PNG Download Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Download a single APAR QR as print-ready 2048px PNG.

**Architecture:** Render a hidden `QRCodeCanvas` beside existing SVG preview. A click handler converts canvas to PNG Blob and downloads it through temporary anchor URL.

**Tech Stack:** React 19, qrcode.react 4.2.0, Canvas API, TypeScript.

## Global Constraints

- PNG fixed at 2048px with error correction Q, four-module margin, black foreground, white background.
- SVG download and print output remain unchanged.
- No new dependency, backend, Firebase, or bulk ZIP export.

---

### Task 1: PNG export button

**Files:**
- Modify: `features/apar-management/ui/qr-label-dialog.tsx`

- [ ] Import `QRCodeCanvas`, add `useRef<HTMLCanvasElement>`, and render hidden 2048px canvas with same QR props as preview SVG.
- [ ] Add asynchronous handler using `canvas.toBlob`, temporary Blob URL, temporary anchor, `{aparId}-qr.png`, then revoke URL; throw when canvas/blob unavailable.
- [ ] Add disabled-while-exporting Download PNG button, success toast, and failure toast.

### Task 2: Verify

- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] In authenticated browser, download PNG, verify 2048×2048 pixels, and scan image with APAR scanner.
