# UPA APAR Management — Detailed Implementation Plan

**Target repo:** `iwandwip/OT-UPA-Insight`  
**Feature ID:** `apar-management`  
**Project name:** `UPA APAR Management`  
**Initial scale:** ±150 APAR  
**Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Shadcn UI, Firebase Auth, Firestore, Firebase Storage  
**Package manager:** `pnpm`

## 1. Objective

Replace the Google Form + Google Sheet prototype with a native module inside `OT-UPA-Insight`.

The production system must support:

- permanent APAR identity (`APAR-001`, etc.);
- QR code attached to the physical cylinder;
- periodic inspection;
- spontaneous report;
- relocation;
- findings and closure;
- inspection/event history;
- configurable inspection period per area;
- due / overdue monitoring;
- optional photo evidence;
- internal dashboard;
- public/mobile QR workflow;
- migration from the current APAR Excel master.

The old Google Form remains only as a requirement and UX reference. Firestore becomes the system of record.


## 2. Repository Alignment

The current repo already uses modular features:

```text
features/<feature-name>/
├── index.ts
├── data/
├── model/
└── ui/
```

Projects are dispatched from:

```text
app/(dashboard)/projects/[id]/page.tsx
```

Dashboard exports are collected in:

```text
components/dashboard/index.ts
```

The APAR module must follow this pattern. Do not create a second dispatcher or a separate application.

Recommended project metadata:

```text
id          : apar-management
name        : UPA APAR Management
description : Digital APAR inspection, finding, relocation, and asset tracking.
category    : maintenance
iconName    : ShieldCheck
accentColor : rose
status      : active
```

These values fit the current repository constants.


## 3. Core Business Rules

### 3.1 APAR ID follows the physical cylinder

Each APAR has one permanent ID:

```text
APAR-001
APAR-002
...
APAR-150
```

The QR label is attached to the cylinder, not to a wall/location point.

If `APAR-021` moves from Produksi to Teknik, it remains `APAR-021`.

### 3.2 Location is dynamic

Store:

```text
currentArea
currentLocation
```

Every historical event also stores the area/location at the moment the event happened.

### 3.3 Event history is append-only

Never rewrite old inspection/report history.

Example:

```text
01 Sep | APAR-017 | INSPECTION | OK
12 Sep | APAR-017 | REPORT     | N.OK
13 Sep | APAR-017 | CLOSURE    | CLOSED
20 Sep | APAR-017 | RELOCATION | Teknik
```

### 3.4 Initial areas

```text
Produksi
QC
Teknik
PPIC
Logistik
```

Area is controlled data. Detail location remains free text.

### 3.5 General checklist

Initial checklist:

```text
Pressure Gauge
Safety Pin
Seal
Hose
Nozzle
Kondisi Fisik Tabung
Bracket / Penempatan
Signage / Penanda APAR
Aksesibilitas APAR
Kondisi / Masa Refill
```

Each result:

```text
OK
N.OK
```

If any checklist item is `N.OK`, overall result is automatically `N.OK`.


## 4. Route Architecture

Two different experiences are required.

### Internal dashboard

```text
/projects/apar-management
```

Used for:

- overview;
- master APAR;
- history;
- findings;
- area config;
- QR management;
- administration.

This route stays inside the normal authenticated dashboard.

### Public/mobile QR route

```text
/apar/[aparId]
```

Example:

```text
/apar/APAR-001
```

This route must be outside `(dashboard)` so it does not render sidebar/dashboard chrome and does not inherit the normal portal `ProtectedRoute`.

Target scan flow:

```text
Scan QR
  ↓
/apar/APAR-017
  ↓
Load APAR
  ↓
Choose:
- Inspection Berkala
- Report Temuan
- Update Lokasi
```


## 5. Suggested Feature Structure

```text
features/apar-management/
├── index.ts
├── model/
│   ├── types.ts
│   ├── schema.ts
│   ├── constants.ts
│   └── derived-status.ts
├── data/
│   ├── assets-firestore.ts
│   ├── events-firestore.ts
│   ├── findings-firestore.ts
│   ├── area-config-firestore.ts
│   ├── storage.ts
│   └── qr.ts
├── lib/
│   ├── checklist.ts
│   ├── due-date.ts
│   ├── ids.ts
│   └── validation.ts
├── ui/
│   ├── dashboard.tsx
│   ├── overview-tab.tsx
│   ├── master-apar-tab.tsx
│   ├── inspection-history-tab.tsx
│   ├── findings-tab.tsx
│   ├── area-config-tab.tsx
│   ├── qr-management-tab.tsx
│   ├── inspection-form.tsx
│   ├── report-form.tsx
│   ├── relocation-form.tsx
│   └── finding-closure-dialog.tsx
└── docs/
    ├── README.md
    └── data-model.md
```

Public route:

```text
app/apar/[aparId]/
├── page.tsx
├── loading.tsx
├── error.tsx
└── apar-public-client.tsx
```


## 6. Firestore Structure

Recommended structure:

```text
projects/
└── apar-management/
    ├── assets/
    ├── events/
    ├── findings/
    ├── areaConfigs/
    └── settings/
```

### 6.1 Assets

Path:

```text
projects/apar-management/assets/{aparId}
```

Document ID should be the APAR ID itself:

```text
APAR-001
```

Recommended fields:

```ts
{
  aparId: "APAR-001",
  assetStatus: "active",
  type: "DCP",
  capacity: "6 kg",
  brand: "",
  serialNumber: "",
  legacyId: "",

  currentArea: "Produksi",
  currentLocation: "Line 18 dekat MCC",

  lastActivityAt: null,
  lastInspectionAt: null,
  lastResult: null,

  nextDueAt: null,
  complianceStatus: "unknown",

  openFindingCount: 0,
  notes: "",

  createdAt,
  createdBy,
  updatedAt,
  updatedBy
}
```

Asset statuses:

```text
active
inactive
retired
```

Inactive/retired assets do not count as overdue.


## 7. Event Model

Path:

```text
projects/apar-management/events/{eventId}
```

Supported event types:

```text
inspection
report
relocation
finding_closure
asset_created
asset_updated
asset_status_changed
```

Example inspection event:

```ts
{
  aparId: "APAR-017",
  type: "inspection",

  actor: {
    uid: "...",
    anonymous: false,
    name: "Iwan",
    email: "..."
  },

  area: "Produksi",
  location: "Line 18 dekat MCC",

  checklist: {
    pressureGauge: "OK",
    safetyPin: "OK",
    seal: "OK",
    hose: "N.OK",
    nozzle: "OK",
    cylinderCondition: "OK",
    bracketPlacement: "OK",
    signage: "OK",
    accessibility: "OK",
    refillCondition: "OK"
  },

  result: "N.OK",
  description: "Hose retak.",
  temporaryAction: "",
  photoUrls: [],
  findingId: "...",
  createdAt
}
```

Event documents are append-only.


## 8. Finding Model

Path:

```text
projects/apar-management/findings/{findingId}
```

MVP rule:

```text
1 APAR
+ 1 N.OK inspection/report
= 1 finding
```

If one inspection has 3 N.OK checklist items, keep them inside one finding.

Recommended schema:

```ts
{
  findingNumber: "FND-2026-0001",
  aparId: "APAR-017",
  sourceEventId: "...",
  sourceType: "inspection",

  openedAt,
  openedBy,

  area: "Produksi",
  location: "Line 18",

  categories: ["hose", "seal"],
  description: "Hose retak dan seal rusak.",
  photoBeforeUrls: [],

  status: "open",

  correctiveAction: "",
  photoAfterUrls: [],

  closedAt: null,
  closedBy: null,
  closureNotes: "",

  createdAt,
  updatedAt
}
```

MVP statuses:

```text
open
closed
```

Do not introduce partial states yet.


## 9. Area Configuration and Due Logic

Path:

```text
projects/apar-management/areaConfigs/{configId}
```

Schema:

```ts
{
  area: "Produksi",
  intervalDays: 30,
  effectiveFrom,
  active: true,
  notes: "",
  createdAt,
  updatedAt
}
```

Inspection interval must not be hard-coded into the UI.

Due-date logic:

```text
last valid periodic inspection
+ current area's active interval
= nextDueAt
```

When an APAR is relocated, recalculate using the new area.

Compliance states:

```text
unknown
on_time
due_soon
overdue
```

`due_soon` warning window can become a configurable setting later.


## 10. Inspection Flow

```text
APAR Page
  ↓
Inspection Berkala
  ↓
Area + Detail Location
  ↓
10 checklist items
  ↓
System calculates overall result
  ↓
All OK?
 ┌────┴────┐
YES        NO
 ↓          ↓
Submit    Description
          Temporary Action
          Optional Photo
             ↓
           Submit
```

On `OK`:

```text
create inspection event
update asset.lastInspectionAt
update asset.lastResult = OK
recalculate nextDueAt
```

On `N.OK`:

```text
create inspection event
create OPEN finding
update asset.lastInspectionAt
update asset.lastResult = N.OK
increment openFindingCount
recalculate nextDueAt
```

Overall result must never be manually selected by the user.


## 11. Report Flow

Used for spontaneous abnormal findings outside scheduled inspection.

```text
APAR Page
  ↓
Report Temuan
  ↓
Area
Detail Location
Finding Categories
Description
Optional Photo
Temporary Action
  ↓
Submit
```

System:

```text
create REPORT event
create OPEN finding
update lastActivityAt
do NOT update lastInspectionAt
```

A spontaneous report does not satisfy periodic inspection compliance.


## 12. Relocation Flow

```text
APAR Page
  ↓
Update Lokasi / Relokasi
  ↓
Area Baru
Detail Lokasi Baru
Alasan Relokasi
  ↓
Submit
```

System:

```text
create relocation event
update currentArea
update currentLocation
recalculate nextDueAt
```

The QR code remains unchanged.


## 13. Finding Closure

Closure is primarily handled in the internal dashboard.

Inputs:

```text
Corrective Action
Closure Notes
Optional After Photo
```

System:

```text
finding.status = closed
finding.closedAt = serverTimestamp
create finding_closure event
decrement asset.openFindingCount
```

Never rewrite the original N.OK event.


## 14. Authentication

### Internal dashboard

Use existing OT-UPA Firebase Auth and project access controls.

### Public QR route

Recommended behavior:

```text
already signed in
→ reuse current user

not signed in
→ Firebase Anonymous Auth
```

Target UX:

```text
Scan QR
→ no visible login page
→ anonymous session created automatically
→ form can be submitted
```

For anonymous users collect:

```text
Name
Email (policy can remain optional initially)
```

Store the anonymous UID together with manually entered identity.


## 15. Firebase Storage

Photos remain optional.

Recommended path:

```text
projects/apar-management/
└── apar/
    └── APAR-017/
        └── events/
            └── <eventId>/
                ├── before/
                └── after/
```

Initial file policy:

```text
image/*
max 10 MB
```

Photo policy:

```text
Inspection OK      → optional
Inspection N.OK    → optional
Report             → optional
Finding Closure    → optional
```

The schema must work correctly when `photoUrls = []`.


## 16. Security Plan

Current Firestore rules in the repo are open for development. APAR must not rely on this in production.

Anonymous/public users should eventually be allowed only to:

```text
read minimum public APAR information
create inspection/report/relocation events
perform only tightly controlled related writes
```

They must not be able to:

```text
delete events
delete assets
arbitrarily edit asset master
edit area configuration
bulk-edit findings
```

Internal authenticated users with appropriate project access can manage:

```text
master APAR
findings
area config
QR management
```

Do not deploy Firestore or Storage rules without explicit approval.

Important architecture constraint:

The repo currently uses the Firebase client SDK only. Do not introduce Firebase Admin SDK or a new server-backend pattern without approval.


## 17. Atomic Write Strategy

Operations that touch multiple documents should be atomic.

Inspection N.OK:

```text
create event
create finding
update asset summary
```

Relocation:

```text
create event
update asset location
```

Finding closure:

```text
update finding
create closure event
update asset openFindingCount
```

Use:

```text
runTransaction
```

or batch writes where appropriate.

Avoid deriving a human-readable finding number from `collection.size + 1`, because concurrent writes can collide.


## 18. Internal Dashboard Tabs

Recommended:

```text
Overview
Master APAR
Inspection History
Findings
Area Config
QR Management
```

### Overview

KPI cards:

```text
Total Active APAR
On Time
Due Soon
Overdue
Open Findings
Current N.OK
```

Tables:

```text
Overdue APAR
Recent N.OK
Open Findings
Recent Activity
```

### Master APAR

Capabilities:

```text
search
filter area
filter status
create
edit
open detail
change status
```

Columns:

```text
APAR ID
Type
Capacity
Area
Location
Status
Last Inspection
Last Result
Next Due
Open Findings
```

### History

Filters:

```text
date
APAR ID
area
result
inspector
event type
```

### Findings

Views:

```text
Open
Closed
All
```

### Area Config

Manage:

```text
inspection interval
effective date
active flag
notes
```

### QR Management

Manage:

```text
QR preview
single QR export
bulk QR export
print labels
```


## 19. Public Mobile Page

Target first screen:

```text
┌─────────────────────────────┐
│ APAR-017                    │
│ DCP • 6 kg                  │
│                             │
│ Area     : Produksi         │
│ Lokasi   : Line 18          │
│ Asset    : ACTIVE           │
│ Kondisi  : OK               │
│                             │
│ Last Inspection: 20 Aug     │
│                             │
│ [ Inspection Berkala ]      │
│ [ Report Temuan ]           │
│ [ Update Lokasi ]           │
└─────────────────────────────┘
```

Requirements:

```text
mobile first
large touch targets
no horizontal scrolling
minimal chrome
clear APAR ID
short form flow
```

Public asset information must stay minimal. Do not expose internal user directories or sensitive audit metadata.


## 20. QR Strategy

QR contains only the canonical URL:

```text
https://<host>/apar/APAR-001
```

Do not embed:

```text
area
location
interval
inspection state
```

Recommended label:

```text
┌──────────────────────────┐
│        [ QR CODE ]       │
│                          │
│        APAR-017          │
│                          │
│ Scan untuk inspeksi /    │
│ report kondisi APAR      │
└──────────────────────────┘
```

The QR should not need reprinting when the APAR is relocated or when the checklist changes.


## 21. Excel Migration

The existing APAR workbook becomes the initial migration source.

Workflow:

```text
Existing APAR Excel
   ↓
validate
   ↓
preview
   ↓
import
   ↓
Firestore becomes source of truth
```

Expected source fields:

```text
APAR_ID
Asset_Status
Jenis_APAR
Kapasitas
Merk
Serial_Number
Current_Area
Current_Location
Notes
Legacy_ID
```

Do not migrate spreadsheet-derived/system columns as authoritative data unless explicitly needed.

Initialize:

```text
lastInspectionAt = null
lastResult = null
nextDueAt = null
openFindingCount = 0
```

Recommended script:

```text
scripts/migrate-apar-master.ts
```

Use existing `exceljs`.

Migration should validate:

```text
required headers
duplicate APAR IDs
invalid APAR ID format
invalid area
invalid asset status
missing required data
```

No destructive/migration write should run without explicit approval.


## 22. Validation and Types

APAR ID format:

```regex
^APAR-\d{3}$
```

Use `as const` unions, not TypeScript `enum`.

Example:

```ts
export const APAR_ASSET_STATUSES = [
  "active",
  "inactive",
  "retired",
] as const

export type AparAssetStatus =
  (typeof APAR_ASSET_STATUSES)[number]
```

Use Zod for:

```text
asset create/edit
inspection
report
relocation
finding closure
area config
Excel import row
```

Use React Hook Form + Zod resolver for UI forms.


## 23. Repository Files Expected to Change

Initial feature integration:

```text
features/apar-management/index.ts
features/apar-management/model/types.ts
features/apar-management/model/schema.ts
features/apar-management/ui/dashboard.tsx
components/dashboard/index.ts
app/(dashboard)/projects/[id]/page.tsx
features/README.md
```

Public QR:

```text
app/apar/[aparId]/page.tsx
app/apar/[aparId]/loading.tsx
app/apar/[aparId]/error.tsx
```

Later:

```text
firebase/firestore.rules
firebase/storage.rules
```

Rules must not be deployed without explicit approval.


## 24. Implementation Phases

### Phase 0 — Requirement Freeze
**Status: DONE**

Confirmed:

```text
±150 APAR
permanent ID
QR on cylinder
movable location
5 initial areas
inspection
report
relocation
OK/N.OK
general checklist
optional photo
finding lifecycle
history
dynamic area interval
```

### Phase 1 — Feature Skeleton

Create feature folder, types, schema, dashboard skeleton, export, dispatcher branch, feature registry entry.

Success:

```text
/projects/apar-management opens
existing projects unaffected
```

### Phase 2 — Firestore Data Layer

Implement typed:

```text
assets
events
findings
area configs
```

### Phase 3 — Master APAR

Implement CRUD, table, filters, detail view.

Start with 5 test assets.

### Phase 4 — Area Config

Implement area list + inspection interval + effective date.

### Phase 5 — Inspection

Implement 10-item checklist, automatic overall result, event write, asset summary update.

### Phase 6 — Findings

Auto-create on N.OK, list, detail, closure.

### Phase 7 — Report

Implement spontaneous report and auto-finding.

### Phase 8 — Relocation

Implement location update + relocation event + due recalculation.

### Phase 9 — Public QR Route

Implement `/apar/[aparId]` mobile page.

### Phase 10 — Anonymous Auth

Enable silent anonymous session for non-portal users.

### Phase 11 — Optional Photo Storage

Implement image upload without making it mandatory.

### Phase 12 — Overview Dashboard

KPI and priority lists.

### Phase 13 — Inspection History

Filters and timeline.

### Phase 14 — QR Management

Preview, bulk generation, printable labels.

### Phase 15 — Excel Migration

Build dry-run importer and migrate initial APAR master.

### Phase 16 — Security Hardening

Firestore + Storage Rules review.

### Phase 17 — Pilot

10–20 APAR, 2–3 areas, multiple users.

### Phase 18 — Full Rollout

Import final master, generate all QR, print labels, attach, sample scan, go live.


## 25. Verification

Follow current repository verification order after TypeScript changes:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Then manual browser QA using:

```bash
pnpm dev
```

No feature should be declared finished before these checks pass.

Important manual QA:

```text
desktop dashboard
mobile QR page
valid APAR
invalid APAR
OK inspection
N.OK inspection
report
relocation
finding closure
anonymous user
authenticated user
```


## 26. UAT Scenarios

### UAT-01
`APAR-001` → Inspection → all OK

Expected:

```text
inspection event
lastResult OK
no finding
nextDue calculated
```

### UAT-02
`APAR-002` → Inspection → Hose N.OK

Expected:

```text
N.OK event
OPEN finding
openFindingCount +1
```

### UAT-03
`APAR-003` → Report Temuan

Expected:

```text
report event
OPEN finding
lastInspectionAt unchanged
```

### UAT-04
`APAR-004` → Relocation PPIC → QC

Expected:

```text
relocation event
currentArea QC
currentLocation updated
nextDue recalculated
```

### UAT-05
Close finding

Expected:

```text
finding CLOSED
closure event
openFindingCount -1
original N.OK history preserved
```

### UAT-06
Scan `/apar/APAR-999`

Expected:

```text
friendly not-found UI
no crash
```

### UAT-07
Anonymous user

Expected:

```text
no visible login step
submission works
anonymous UID stored
```


## 27. Definition of Done

MVP is complete when:

- [ ] `apar-management` is a native OT-UPA project.
- [ ] Dashboard is connected through the existing dispatcher.
- [ ] Master APAR CRUD works.
- [ ] Permanent APAR IDs work.
- [ ] ±150 APAR can be represented.
- [ ] Public QR route resolves APAR correctly.
- [ ] Inspection works.
- [ ] Report works.
- [ ] Relocation works.
- [ ] Overall result is automatic.
- [ ] N.OK creates a finding.
- [ ] Finding closure works.
- [ ] History is append-only.
- [ ] Current area/location are stored.
- [ ] Area intervals are configurable.
- [ ] Due/overdue works.
- [ ] Optional photo upload works.
- [ ] Overview dashboard works.
- [ ] History filtering works.
- [ ] QR labels can be generated.
- [ ] Excel master can be migrated.
- [ ] Anonymous field UX works.
- [ ] Invalid QR/APAR routes are handled.
- [ ] Firestore/Storage security is hardened before production.
- [ ] `pnpm lint` passes.
- [ ] `npx tsc --noEmit` passes.
- [ ] `pnpm build` passes.
- [ ] Manual QA passes.


## 28. Non-Goals for MVP

Do not add yet:

```text
GPS validation
NFC
offline PWA
WhatsApp notification
email reminder
multi-level approval
finding assignment/SLA
vendor portal
CMMS integration
SAP integration
predictive analytics
automatic refill scheduling
```

These can be evaluated after the first stable rollout.


## 29. Key Risks

### Public write security
Mitigation:

```text
anonymous auth
strict rules
typed validation
append-only events
restricted master mutations
```

### Duplicate APAR ID
Mitigation:

```text
APAR ID as Firestore document ID
validation
migration duplicate check
```

### Finding ID collision
Mitigation:

```text
transaction counter
or Firestore internal ID + separate display number
```

### Photo storage growth
Mitigation:

```text
photo optional
image-only
size limit
future compression if required
```

### Relocation data quality
Mitigation:

```text
controlled Area
free-text Detail Location
display current/previous location
```


## 30. Recommended Development Order

```text
1. Feature skeleton
2. Firestore types/data layer
3. Master APAR
4. Area Config
5. Inspection
6. Findings
7. Report
8. Relocation
9. Public QR route
10. Anonymous Auth
11. Photo upload
12. Overview dashboard
13. History
14. QR generation
15. Excel migration
16. Security hardening
17. Pilot
18. Rollout
```

Do not start from QR generation. First make the feature and data model stable.


## 31. Final Architecture

```text
                         OT-UPA-INSIGHT
                               │
                 ┌─────────────┴─────────────┐
                 │                           │
                 ▼                           ▼
       INTERNAL DASHBOARD               PUBLIC QR
/projects/apar-management           /apar/[aparId]
                 │                           │
       ┌─────────┼─────────┐                 │
       ▼         ▼         ▼                 ▼
    MASTER    FINDINGS   HISTORY          APAR PAGE
                                          │
                              ┌───────────┼───────────┐
                              ▼           ▼           ▼
                          INSPECTION     REPORT     RELOCATION
                              │           │           │
                              └──────┬────┴──────┬────┘
                                     ▼           ▼
                                  FIRESTORE   STORAGE
                                     │
                       ┌─────────────┼─────────────┐
                       ▼             ▼             ▼
                    ASSETS         EVENTS       FINDINGS
                       │
                       ▼
                  AREA CONFIG
```


## 32. Migration from Previous Prototype

Previous concept:

```text
Google Form
Google Sheets
Apps Script
GDrive
Prefilled URLs
```

New production architecture:

```text
Next.js React forms
Firestore
TypeScript data layer
Firebase Storage
/apar/[aparId]
```

The existing Google Form and workbook should be retained as:

```text
requirement reference
field-name reference
initial APAR master source
migration source
```

They should not remain as a second production database after rollout.


## 33. Repository References Used for This Plan

This plan is aligned with the current repository structure and conventions found in:

```text
AGENTS.md
features/AGENTS.md
features/README.md
package.json
app/(dashboard)/projects/[id]/page.tsx
components/dashboard/index.ts
components/dashboard-layout.tsx
lib/firebase/projects.ts
lib/firebase/seed-projects.ts
lib/types/project.ts
lib/constants/project-config.ts
lib/utils/icon-mapper.ts
features/technical-warehouse/data/warehouse.ts
firebase/firestore.rules
firebase/storage.rules
```

## 34. Immediate Next Milestone

After this plan is approved:

```text
Phase 1
→ create features/apar-management skeleton
→ export AparManagementDashboard
→ add dispatcher branch
→ add project registry documentation
→ verify lint/typecheck/build
```

Only after the skeleton is stable should APAR Firestore business logic be implemented.
