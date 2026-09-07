# APAR Scanner Loading Design

## Goal

Show camera startup progress in QR scanner dialog and prevent start/stop races while `Html5Qrcode.start()` is pending.

## Behavior

- Click `Mulai Kamera` immediately shows `Menyalakan kamera...` with spinner in button and preview overlay.
- Loading ends when `start()` resolves or rejects.
- Stop and image upload disable while startup is pending.
- After startup resolves, Start disables and Stop enables; after Stop, Start enables again.
- If dialog unmounts during startup, scanner stops after pending `start()` resolves.

## Implementation

`apar-scanner.tsx` retains refs for async scanner ownership and adds React `running` state for rendered controls. A small exported control-state helper keeps UI state testable. `cancelledRef` bridges unmount while camera startup is in flight.

## Verification

- Node test verifies loading/running control state.
- Run scanner helper tests, lint, TypeScript check, and build.
- Manual QA: permission prompt shows overlay; success enables Stop; denied permission removes overlay and shows error; closing dialog during startup does not leave camera active.
