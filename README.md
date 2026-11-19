# OT-UPA-Insight

IoT monitoring and production management portal for PT Ultra Prima Abadi (OT Group) Pandaan Factory.

Next.js 16 + React 19 + Firebase + Tailwind CSS v4. You manage factory equipment, production data, and users from one web portal.

---

## Table of Contents

1. [Company Background](#company-background)
2. [Project Background](#project-background)
3. [Overview](#overview)
4. [Features](#features)
5. [Projects](#projects)
6. [Target Users](#target-users)
7. [Technology Stack](#technology-stack)
8. [Getting Started](#getting-started)
9. [Available Commands](#available-commands)
10. [Project Structure](#project-structure)
<<<<<<< HEAD
11. [Primary Documentation](#primary-documentation)
12. [Architecture](#architecture)
13. [Development Guidelines](#development-guidelines)
14. [Security](#security)
15. [License](#license)
=======
11. [Architecture](#architecture)
12. [Development Guidelines](#development-guidelines)
13. [Security](#security)
14. [License](#license)
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

---

## Company Background

### PT Ultra Prima Abadi (UPA)

PT Ultra Prima Abadi started in 1976. The company forms the first FMCG business unit of OT Group.

- **Founded**: 1976
- **Parent**: OT Group
- **Industry**: Food and Beverage Manufacturing
- **Location**: Pandaan Factory, Pasuruan, East Java
- **Employees**: 1,351+
- **Website**: https://www.ot.id

### OT Group

OT Group produces consumer brands across Indonesia:

- **Beverages**: Teh Gelas, Teh Kotak, Fruit Tea, MintZ
- **Snacks**: Tango, Oops, Fullo, Klop, Chizmill, Jagak, Walut
- **Personal Care**: Kiranti, Formula

---

## Project Background

### The Need

The Engineering (Project/R&D) division needed a central system for factory equipment. Factory work involves machines and devices that demand:

- Live operational monitoring
- Performance tracking and analytics
- Remote control
- Alerts for anomalies
- Historical data for maintenance and optimization

### The Solution

OT-UPA-Insight gives you one web hub for monitoring and control. You can:

- Check live status for all connected equipment
- Track production metrics and KPIs
- Receive alerts for anomalies
- Manage projects and users without code changes

---

## Overview

OT-UPA-Insight runs as a web portal for manufacturing. You open it in a browser and see factory state in real time.

- **Web-based**: You access it from any modern browser
- **Live data**: Firebase Realtime Database and Firestore push updates as they happen
- **Dynamic projects**: You add new monitoring points through the Admin UI, you do not need a code deploy for each new machine
- **Role-based access**: Firebase Auth plus Firestore `users/{uid}` roles gate routes

---

## Features

| Area | What you get |
|------|--------------|
| **Dashboard** | Factory status summary, project cards with live status, direct links to monitoring modules |
| **Admin** | Project CRUD, user and role management, position hierarchy, seed and reseed tools, activity logs |
| **Monitoring** | Tray tracking with loss detection, cooler status with remote pulse, energy metrics (V/A/W/kWh), mixer control |
| **Production Flow** | OEE and EEPE, LHP and RP Wafer, Plan vs Actual, BP/BS, downtime, MPP, SIC board, item mapping, master data |
| **Reports and Ops** | Daily report form with drafts and image attachments, shift report builder with WhatsApp export, yield consolidation, warehouse inventory |
| **AI Chat** | UPA-Bot chat at `/chat`, provider selection (OpenAI, Google, Anthropic, OpenRouter, Groq), 10-minute model cache |

---

## Projects

You create projects from the Admin panel. Each project maps to a dashboard at `/projects/[id]`. The seed script creates four base projects, and the codebase ships 11 dispatcher branches.

### Seeded Projects

| ID | Name | Category | Purpose |
|----|------|----------|---------|
| `energy-monitoring` | UPA Energy Monitoring | monitoring | Power, peak load, efficiency |
| `mixer-automation` | UPA Mixer Automation | automation | Mixer control and temperature checks |
| `biscuit-counter` | UPA Biscuit Counter | analytics | Biscuit line counting and throughput |
| `tray-watcher` | UPA Tray Watcher | monitoring | Tray movement and loss detection |

### Feature Dashboards

| Feature | Route | Core use |
|---------|-------|----------|
| Tray Watcher | `/projects/tray-watcher` + `/projects/[id]/[gatewayId]` + `/projects/[id]/[gatewayId]/[nodeId]` | Gateway and node mesh tracking, history, crash logs |
| Cooler Monitor | `/projects/cooler-monitor` | Cooler LED state and remote power pulse |
| Energy Monitoring | `/projects/energy-monitoring` | PZEM-004T metrics and cost |
| Mixer Automation | `/projects/mixer-automation` | Mixer start, stop, reset and water dosing |
| Production Flow | `/projects/production-flow` | OEE, EEPE, BP/BS, downtime, MPP, SIC, weekly reports (278 files, 75 TSX, largest domain) |
| APAR Management | `/projects/apar-management` + `/apar/[serialNumber]` | APAR master, inspections, findings, relocation, compliance, QR |
| Quick Attendance | `/projects/quick-attendance` | Attendance master data and input across 10 data surfaces |
| Production Daily Report | `/projects/production-daily-report-form` | Multi-line daily reports with photos and loss calc |
| Shift Report Builder | `/projects/shift-report-builder` | HT/HK/HL staffing and WhatsApp formatter |
| Technical Warehouse | `/projects/technical-warehouse` | Spare parts inventory and transactions |
| Yield Management | `/projects/yield-management-system` | Daily and weekly BS consolidation |

You set status per project (`active`, `maintenance`, `inactive`, `archived`). You restrict access with `allowedUserIds`. Archived projects require admin role.

---

## Target Users

| User | What you do in the portal |
|------|---------------------------|
| **Plant Workers** | View equipment status, acknowledge alerts, check production counts |
| **Supervisors** | Monitor area performance, generate reports, handle alerts |
| **Engineers (R&D/Project)** | Configure equipment, add devices via Admin, manage project status |
| **Management** | Review KPIs and executive dashboards |

---

## Technology Stack

### Frontend

| Technology | Version | Purpose |
|------------|---------|---------|
| Next.js | 16.1.3 | App Router, server components, route groups |
| React | 19.2.3 | UI and hooks |
| TypeScript | 5 (strict) | Type safety, `as const` unions |
| Tailwind CSS | v4 | Utility styling |
| Shadcn UI | new-york style | Radix-based primitives |
| Lucide React | 0.562.0 | Icons, resolved via `lib/utils/icon-mapper.ts` |
| Sonner | 2.0.7 | Toast feedback |
| Recharts | 2.15.4 | Charts for production and energy |
| @xyflow/react | 12.10.1 | Mesin flow visualization |
| @tanstack/react-table, @tanstack/react-virtual | 8.21.3, 3.13.19 | Tables and virtualization |

### Backend and Data

| Technology | Purpose |
|------------|---------|
| Firebase Auth | Email and password auth, session persistence |
| Firestore | Structured data: users, projects, positions, activity logs, all production-flow collections |
| Realtime Database | High-frequency IoT data for tray-watcher, cooler, energy |
| Storage | Daily report photos and videos, 10 MB limit, image and video mime check |
| Vercel AI SDK (`ai` 6.0.69) + providers `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/anthropic`, `@openrouter/ai-sdk-provider`, `@ai-sdk/groq` | Chat streaming at `POST /api/chat` |
| Sentry (`@sentry/nextjs` 10.57) | Error and performance monitoring, tunnel `/monitoring` |

### Tooling

| Tool | Purpose |
|------|---------|
| pnpm | Package manager, you use it for all installs |
| ESLint (flat config `eslint.config.mjs`) | Lint |
| `xlsx-js-style` 1.2 + `exceljs` 4.4 + `pako` 2.1 | Excel import, export, compression |
| `opencode-codebase-index` 0.8 | Local codebase search index |
| `nextjs-toploader` 3.9 | Top progress bar |
| `react-hook-form` + `zod` 3.25 + `@hookform/resolvers` | Forms and validation |

---

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm

### Installation

```bash
git clone <repository-url>
cd OT-UPA-Insight
pnpm install
```

No `.env.example` ships in the repo. You create `.env.local` by hand.

### Environment

Create `.env.local` at the repo root:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_DATABASE_URL=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=...

# Optional: Sentry
NEXT_PUBLIC_SENTRY_DSN=...

# Optional: AI provider keys for server-side model list sync
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
GOOGLE_GENERATIVE_AI_API_KEY=...
# or GOOGLE_API_KEY
OPENROUTER_API_KEY=...
GROQ_API_KEY=...
```

Firebase config lives at `lib/firebase/config.ts:18`. The app reads `NEXT_PUBLIC_FIREBASE_*` vars and calls `initializeApp` once.

### Run

```bash
pnpm dev        # http://localhost:3113
pnpm build      # production build
pnpm start      # http://localhost:3114
```

---

## Available Commands

```bash
pnpm dev                              # dev server on :3113
pnpm dev -p <port>                    # custom port
pnpm build                            # production build
pnpm start                            # prod server on :3114
pnpm lint                             # ESLint flat config
npx tsc --noEmit                      # type check, strict

pnpm migrate:projects                 # wipe and reseed 4 base projects (lib/firebase/seed-projects.ts)
pnpm migrate:production-flow-monthly  # migrate production-flow "latest" docs to per-monthKey docs
pnpm seed:quick-attendance            # seed Quick Attendance master data

pnpm deploy:firebase                  # deploy firestore, database, storage rules
pnpm deploy:firebase:rules            # deploy only rules
pnpm deploy:firebase:dry              # dry run

# Ad-hoc regression checks (no test runner wired)
tsx scripts/analyze/<name>.ts
```

No JavaScript test script is configured. Node tests run with `pnpm exec tsx --test`; Gmail tools have pytest tests. Analysis scripts in `scripts/analyze/` act as manual regression.

---

## Project Structure

```
OT-UPA-Insight/
├── app/                          # Next.js App Router
│   ├── page.tsx                  # / → redirect to /projects
│   ├── offline/page.tsx          # PWA offline fallback
│   ├── apar/[serialNumber]/      # authenticated APAR field route
│   ├── layout.tsx                # root layout, AuthProvider + Theme + Toaster
│   ├── globals.css
│   ├── error.tsx / global-error.tsx / not-found.tsx
│   ├── api/
│   │   ├── chat/route.ts         # POST streaming chat
│   │   ├── ai/provider-models/route.ts  # GET model list
│   │   ├── apar/recap-template/route.ts  # GET APAR recap workbook template
│   │   └── health/route.ts
│   ├── auth/                     # outside dashboard group
│   │   ├── layout.tsx            # theme toggle only
│   │   ├── login/  register/  forgot-password/
│   │   └── error.tsx / loading.tsx / not-found.tsx
│   ├── (dashboard)/              # route group, SidebarLayout > DashboardLayout
│   │   ├── layout.tsx / loading.tsx / error.tsx / not-found.tsx
│   │   ├── projects/
│   │   │   ├── page.tsx          # project grid, filters, favorites
│   │   │   └── [id]/
│   │   │       ├── page.tsx      # dashboard dispatcher (11 feature branches)
│   │   │       ├── loading.tsx / error.tsx
│   │   │       └── [gatewayId]/[nodeId]/page.tsx  # tray-watcher node detail
│   │   ├── admin/                # AdminRoute guard
│   │   │   ├── layout.tsx
│   │   │   ├── projects/  users/  ai-settings/
│   │   │   └── loading.tsx / error.tsx
│   │   ├── chat/  profile/  activity/  about/  help/
│   │   └── help/articles/[slug]/
│   └── help/                     # empty placeholder; active help is under (dashboard)/help
├── components/
│   ├── auth/                     # login-form, register-form, protected-route, admin-route, project-access-route
│   ├── admin/                    # 21 dialogs and tables (users, projects, positions, AI settings)
│   ├── chat/                     # chat-interface, message, input, provider selectors, markdown-renderer
│   ├── dashboard/shared/         # dashboard-placeholder, project-dashboard-header
│   ├── layout/                   # dashboard-header
│   ├── profile/                  # profile-view, edit, password, AI and font settings
│   ├── projects/                 # project-card, project-grid
│   ├── providers/                # connection-status-provider
│   ├── ui/                       # 30+ shadcn primitives (button, card, dialog, table, etc.)
│   ├── app-sidebar.tsx           # nav + conditional Admin Area
│   ├── sidebar-layout.tsx / dashboard-layout.tsx / theme-provider.tsx
│   └── dev/react-grab.tsx
├── features/                     # domain modules, each owns data + ui (+ model where needed)
│   ├── production-flow/          # 278 files, 75 TSX: OEE, EEPE, LHP, MPP, BP/BS, PVA, RP Wafer, SIC, weekly, daily-report
│   ├── tray-watcher/             # mesh tracking, gateways, nodes, history, crash-log
│   ├── cooler-monitor/           # cooler LED state plus remote control
│   ├── energy-monitoring/        # PZEM-004T V/A/W/kWh plus cost
│   ├── mixer-automation/         # mixer dosing control
│   ├── quick-attendance/         # 10 data surfaces, master + input + rekap
│   ├── production-daily-report-form/  # multi-line daily report with drafts and preview
│   ├── shift-report-builder/     # HT/HK/HL staffing plus WhatsApp export
│   ├── technical-warehouse/      # inventory plus transactions
│   └── yield-management-system/  # daily and weekly BS consolidation
├── lib/
│   ├── firebase/                 # config, auth, firestore, rtdb, users, projects, positions, activity, ai-settings
│   ├── ai/                       # providers, types, limits, system-prompt, context-loader, provider-model-fetcher
│   ├── ai/project-contexts/      # tray-watcher, cooler-monitor, energy-monitoring, mixer-automation
│   ├── hooks/                    # use-role, use-projects-filter, use-ai-provider-settings, use-provider-models
│   ├── types/                    # user, project, position
│   ├── utils/                    # excel, export-helper, icon-mapper, validators
│   ├── constants/project-config.ts
│   └── monitoring.ts             # Sentry captureException wrapper
├── hooks/                        # use-mobile, use-local-storage, use-font-size, use-shared-month
├── firebase/                     # firestore.rules, database.rules.json, storage.rules, firestore.indexes.json
├── firmware/                     # Arduino ESP32 mesh, UPATrayWatcher V5 + UPACoolerMonitor V4 active, deprecated Biscuit/Energy
├── scripts/
│   ├── migrate-projects.ts / migrate-production-flow-monthly.ts / seed-quick-attendance.ts
│   ├── analyze/*.ts              # ad-hoc regression scripts (run with tsx)
│   ├── oee-sync/*.ts / python/* / mpp/* / gla/* / excel-data/*
│   └── ...
├── docs/superpowers/
│   ├── plans/ / specs/           # design docs for feature work
│   └── ...
├── instrumentation.ts / instrumentation-client.ts  # Sentry server/edge/client init
├── sentry.server.config.ts / sentry.edge.config.ts
├── opencode.json                 # MCP servers: context7, exa, shadcn, magicui, playwright
├── eslint.config.mjs / next.config.ts / tsconfig.json / components.json
└── AGENTS.md                     # agent working guide
```

---

<<<<<<< HEAD
## Primary Documentation

These six top-level directories define project documentation boundaries. `README.md` serves people; `AGENTS.md` gives coding agents rules and navigation pointers.

| Area | Human overview | Agent guide | Read before changing |
|------|----------------|-------------|----------------------|
| `/` | [`README.md`](README.md) | [`AGENTS.md`](AGENTS.md) | Project-wide changes |
| `app/` | [`app/README.md`](app/README.md) | [`app/AGENTS.md`](app/AGENTS.md) | Routes, layouts, or API handlers |
| `features/` | [`features/README.md`](features/README.md) | [`features/AGENTS.md`](features/AGENTS.md) | Feature modules or dashboard behavior |
| `firebase/` | [`firebase/README.md`](firebase/README.md) | [`firebase/AGENTS.md`](firebase/AGENTS.md) | Firebase rules, indexes, or deployment mapping |
| `firmware/` | [`firmware/README.md`](firmware/README.md) | [`firmware/AGENTS.md`](firmware/AGENTS.md) | Arduino or ESP32 code |
| `scripts/` | [`scripts/README.md`](scripts/README.md) | [`scripts/AGENTS.md`](scripts/AGENTS.md) | Migrations, seeds, analyzers, or automation |

Supporting pairs: [`features/apar-management/`](features/apar-management/) and [`scripts/python/`](scripts/python/). Read them when working inside those subtrees.

Start with the root pair, then read the pair nearest to files you will change. Nested agent guides add scoped rules; explicit user instructions take precedence.

---

=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
## Architecture

### High-Level

```mermaid
flowchart TB
    Browser --> NextApp["Next.js 16 App Router<br/>app/layout.tsx, (dashboard)/layout.tsx"]
    NextApp --> AuthGuard["ProtectedRoute / AdminRoute / ProjectAccessRoute"]
    AuthGuard --> Dashboards["Feature Dashboards<br/>features/* (11 domains)"]
    Dashboards --> Firestore["Firestore<br/>users, projects, positions, activity<br/>production-flow per-monthKey docs"]
    Dashboards --> RTDB["Realtime Database<br/>tray-watcher gateways, cooler, energy"]
    Dashboards --> Storage["Storage<br/>daily-report photos and videos"]
    Dashboards --> AIAPI["/api/chat (stream)<br/>/api/ai/provider-models"]
    AIAPI --> Providers["Providers<br/>OpenAI, Google, Anthropic, OpenRouter, Groq"]
    RTDB --> Bridge["ESP32 Bridge Nodes<br/>painlessMesh / UPAMesh"]
    Bridge --> Devices["Devices<br/>UPATrayWatcher, UPACoolerMonitor"]
    Firestore --> Sentry["Sentry<br/>instrumentation.ts, /monitoring tunnel"]
```

GitHub renders this Mermaid block. You do not need to export a PNG.

### Data Flow

1. **Auth**: You sign in with email and password. `lib/firebase/auth.ts:loginWithEmail` sets persistence and calls `signInWithEmailAndPassword`. `lib/firebase/auth-context.tsx` listens with `onAuthStateChanged`, loads `users/{uid}` via `getUserProfile`, and throttles `lastSeenAt` writes to 15 minutes.

2. **Metadata**: You read and write structured data in Firestore. Projects live at `projects/{projectId}`, users at `users/{uid}`, activity at `projects/{projectId}/activity/{id}`. Production Flow uses dual-write `projects/{projectId}/{collection}/{monthKey}` plus `latest` migration via `migrate:production-flow-monthly`.

3. **Live IoT**: ESP32 devices form a mesh and push telemetry through a Bridge node to Realtime Database. The web app subscribes with `subscribeCoolerMonitorDevices`, `subscribeEnergyMonitoringDevices`, `subscribeMixerDevices`, and `subscribeTrayWatcherGateways` helpers and renders live KPIs.

4. **AI**: You send messages to `POST /api/chat`. The API builds a system prompt from `lib/ai/system-prompt.ts` plus `project-contexts/*.md`, picks a model via `lib/ai/providers.ts`, checks `settings/ai-providers` allowances, and streams the response. Model lists come from provider APIs via `provider-model-fetcher.ts` with a 10-minute cache and persist to `ai-provider-models/{provider}`.

---

## Development Guidelines

Read `AGENTS.md` before you change code. It covers:

- Package manager and verification order
- Route and Firebase conventions
- File naming and import style
- When to read subtree guides (`firmware/AGENTS.md`, `scripts/python/AGENTS.md`)

Quick checks after you change TypeScript:

```bash
pnpm lint
npx tsc --noEmit
pnpm build   # when you touch routes, config, or shared infra
```

You QA UI changes in `pnpm dev` on :3113. No automated UI tests run in CI.

Branch style:

```
main          # production
develop       # integration
feature/*     # feature work
bugfix/*      # fixes
```

---

## Security

### What protects you now

- **Auth**: Email and password via Firebase Auth, session persistence `browserLocal` or `browserSession`
- **Route guards**: `components/auth/protected-route.tsx` redirects to `/auth/login?from=`, `admin-route.tsx` checks `role === "admin"`, `project-access-route.tsx` checks `allowedUserIds` and archived status
- **Validation**: Zod schemas for login, register, and daily report forms (`lib/utils/validators.ts`, `features/production-daily-report-form/model/schema.ts`)
- **Headers**: `next.config.ts:5` sets `X-Content-Type-Options`, `X-Frame-Options DENY`, `HSTS`, `Referrer-Policy`, `Permissions-Policy` for camera, geolocation, mic, payment, usb
- **RBAC**: `users/{uid}.role` is `user` or `admin`, new users default to `user`, only admins promote via `admin/users` table

### What needs hardening before production

- **APAR rules are hardened** in `firebase/firestore.rules:24`; non-APAR Firestore catchalls and RTDB root rules remain open for development. Tighten those non-APAR rules before production.

Never commit:

- `.env` or `.env.local`
- API keys, tokens, passwords

---

## License

Internal use. PT Ultra Prima Abadi (OT Group). You do not distribute this code outside the company.

---

## Contact

- **Department**: Engineering (Project/R&D), PT Ultra Prima Abadi
- **Location**: Pandaan Factory, Pasuruan, East Java
- **Parent**: OT Group (https://www.ot.id)
- For support you contact the dev team through internal channels.
<<<<<<< HEAD


## Setup Gratis (Tanpa Blaze)

Lihat [docs/free-setup.md](docs/free-setup.md) untuk menjalankan dengan kuota gratis (Supabase Storage + cron gratis).
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
