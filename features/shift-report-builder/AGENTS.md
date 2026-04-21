# AGENTS.md — Shift Report Builder

See `/AGENTS.md` for repo-wide rules and verification commands. This file adds guidance for `features/shift-report-builder/`.

## Scope
- Mobile-first manpower and shift reporting UI with WhatsApp-ready output.
- Firestore-backed master data and shared draft storage for the project route.

## Do / Don't

**Do:**
- Keep mobile interactions fast: large tap targets, short vertical sections, sticky primary actions.
- Prefer freeform inputs with guided defaults over rigid schemas for line assignments.
- Keep WhatsApp formatting logic centralized in `model/formatter.ts`.
- Use Firestore only for small config and latest-draft documents.

**Don't:**
- Don't couple this feature to production-flow business logic.
- Don't add heavy table layouts or desktop-only patterns.
- Don't scatter text-formatting rules across UI components.

## Verification
- Check the form on 390x844, 834x1194, and 1280x800.
- Verify line add/remove flows, preview sheet, and clipboard copy.
