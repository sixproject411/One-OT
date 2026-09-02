# APAR Camera Policy Design

## Goal

Restore browser camera permission prompts for APAR QR scanning without enabling microphone, geolocation, payment, or USB access.

## Root Cause

`next.config.ts` sends `Permissions-Policy: camera=()` for every route. This disables `getUserMedia()` before browser permission handling, which produces `NotAllowedError` without a camera popup or browser permission control.

## Approved Design

- Set global policy to `camera=(self)`.
- Keep `geolocation=(), microphone=(), payment=(), usb=()` blocked.
- Keep scanner lifecycle and QR parsing unchanged.
- Treat `NotAllowedError` as a denied camera state in scanner dialog so guide remains visible after a user denial.

## Success Criteria

- `Permissions-Policy` response header contains `camera=(self)`.
- `http://localhost:3113/apar/APAR-001` can reach browser camera permission prompt.
- A denied camera request shows APAR permission instructions.
- No Firebase rules, indexes, Storage, QR payload, or auth changes.
