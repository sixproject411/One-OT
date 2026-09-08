# APAR Five-Item Checklist Design

## Goal

Replace APAR inspection and finding categories with five required checks: Tabung, Tuas, Selang, Kunci Pengaman, and Corong.

## Data Model

- Keys: `cylinder`, `lever`, `hose`, `safetyLock`, `nozzle`.
- Labels: Tabung, Tuas, Selang, Kunci Pengaman, Corong.
- Each value remains `OK` or `N.OK`.
- No existing APAR inspection, report, event, or finding data exists. No migration or legacy compatibility path is required.

## Flow

`APAR_CHECKLIST_KEYS` remains canonical. Types, result derivation, inspection radio fields, report category checkboxes, and finding labels derive from it. Inspection and report transactions retain their event, finding, and asset-summary behavior.

## Validation

`inspectionFormSchema` requires all five new keys. Report categories accept only new keys. Old ten-key payloads are invalid because required new keys are absent.

## Verification

Update focused unit and emulator fixtures, run focused tests, lint, TypeScript, production build, then inspect authenticated inspection and report forms.
