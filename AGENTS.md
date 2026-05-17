# AGENTS.md

## Overview

- **Project**: OT-UPA-Insight — IoT monitoring & production management portal for PT Ultra Prima Abadi (OT Group) Pandaan factory
- **Stack**: Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4, Shadcn UI (new-york style), Firebase (Auth + Firestore + RTDB)
- **Package manager**: `pnpm` only
- **Root redirect**: `/` → `/projects`

## Codebase Index Policy

This project uses `opencode-codebase-index`. For unfamiliar code, feature tracing, architecture understanding, bug investigation, domain logic discovery, or refactor preparation, use codebase index tools before broad grep/read exploration.

### Preferred investigation flow

1. `codebase_peek` — low-token location discovery
2. `codebase_search` — conceptual or behavior-based queries
3. `implementation_lookup` — authoritative implementations
4. `call_graph` — trace callers/callees after identifying a function
5. Read only the top relevant files after retrieval
6. Use `grep`/ripgrep for exact identifiers, strings, constants, route names, table names, and exhaustive confirmation

### Good vs vague semantic queries

| Good (behavior-based) | Avoid (keyword-only) |
|---|---|
| `"function that validates shift attendance before saving"` | `"attendance"` |
| `"flow that submits production worker activity report"` | `"submit"` |
| `"handler that calculates attendance summary per shift"` | `"service"` |
| `"where production report activities are persisted"` | `"error"` |
| `"authorization logic before accessing dashboard route"` | — |

### Re-index triggers

Check `index_status` or run `index_codebase` after:
- Branch switches
- Large pulls or rebases
- Directory moves / renames
- Many generated files

Use `index_codebase` with `force: true` only after changing embedding provider/model or when search results are clearly stale.

## Subtree Agent Guides

Only two exist — check before editing those areas:

| Location | When to read |
|----------|-------------|
| `firmware/AGENTS.md` | Editing any firmware (Arduino/ESP32) code |
| `scripts/python/AGENTS.md` | Editing Python scripts (sanitizer, BSBB, BSBK, LHP) |

## Setup & Commands

```bash
pnpm install
# No .env.example in repo. Create .env.local manually with NEXT_PUBLIC_FIREBASE_* vars + optional AI provider keys.
pnpm dev        # Dev server on :3113
pnpm build      # Production build
pnpm start      # Prod server on :3114
pnpm lint       # ESLint flat config (eslint.config.mjs)
npx tsc --noEmit  # TypeScript strict check
```

### Migration scripts

```bash
pnpm migrate:projects                    # Wipe & reseed 4 default projects
pnpm migrate:production-flow-monthly     # Migrate "latest" docs → per-monthKey docs
pnpm seed:quick-attendance               # Seed Quick Attendance master data
```

## Verification Order (no test suite)

There is **no test runner** configured. The only `.test.ts` file (`features/production-flow/data/plan-vs-actual-cluster-builder.test.ts`) has no runner wired up. Analysis scripts in `scripts/analyze/*.ts` serve as ad-hoc regression tests — run via `tsx scripts/analyze/<name>.ts`.

After TS changes:
1. `pnpm lint`
2. `npx tsc --noEmit`
3. `pnpm build` (for route/config/infra changes)
4. Manual browser QA on `pnpm dev` (no automated UI tests)

## Architecture Essentials

### Routes

| Pattern | Notes |
|---------|-------|
| `/` → redirect to `/projects` | Root page is a server component redirect |
| `/auth/*` | Outside dashboard group, own layout with theme toggle |
| `/(dashboard)/*` | Route group — `/projects`, `/admin/*`, `/chat`, `/help`, `/profile`, `/activity` |
| `/projects/[id]` | Dynamic project dashboard per category |
| `/projects/[id]/[nodeId]` | Only wired for tray-watcher node detail |
| `/admin/*` | Wrapped in `AdminRoute` guard |
| `/api/chat` | POST — AI chat streaming |
| `/api/ai/provider-models` | GET — list models per provider |

No `loading.tsx` or `error.tsx` files exist anywhere.

### Firebase

- **Client SDK only** — no Firebase Admin SDK in the repo
- Config via `NEXT_PUBLIC_FIREBASE_*` env vars, initialized in `lib/firebase/config.ts`
- **Firestore**: metadata (users, projects, positions, activity logs, all production-flow data)
- **Realtime Database**: live IoT data (tray-watcher, cooler, energy)
- Auth: email/password, persisted to Firestore `users/{uid}` with role-based guards (`protected-route.tsx`, `admin-route.tsx`)

### Domains by directory

| Directory | Role |
|-----------|------|
| `features/production-flow/` | **Largest domain (~155 files)** — OEE, EEPE, LHP, MPP, BP/BS, Plan-vs-Actual, RP Wafer, SIC Board, Daily Reports, item mapping, master data |
| `features/tray-watcher/` | Real-time tray tracking — sensors, mesh, history |
| `features/cooler-monitor/` | Cooler status monitoring |
| `features/energy-monitoring/` | PZEM-004T energy metrics |
| `features/mixer-automation/` | Mixer live status/control |
| `features/quick-attendance/` | Attendance recording + master data |
| `features/production-daily-report-form/` | Daily report form + draft + preview |
| `features/shift-report-builder/` | Shift report composition |
| `features/technical-warehouse/` | Spare parts / tools inventory |
| `features/yield-management-system/` | Yield quality tracking |

### Firmware/web boundary

- Firmware lives in `firmware/` — **never import into web app**
- 4 devices: UPATrayWatcher, UPACoolerMonitor, UPABiscuitCounter, UPAEnergyMonitoring
- All ESP32-based, mesh network (painlessMesh or custom UPAMesh), Firebase sync via Bridge node
- See `firmware/AGENTS.md` for Arduino file structure rules

### AI integration (UPA-Bot)

- Chat at `/chat`, API at `POST /api/chat`
- Multiple providers: OpenAI, Google, Anthropic, OpenRouter, Groq
- System prompt in Indonesian with OT Group context
- Models fetched from provider APIs with 10-min in-memory cache
- Admin can enable/disable providers/models in Firestore (`settings/ai-providers`)
- Context files: `lib/ai/project-contexts/*.md`

## Conventions (non-obvious)

- **Imports**: `@/` absolute paths preferred; `import type` for type-only
- **Files**: kebab-case (`cooler-monitor.tsx`, `use-local-storage.ts`)
- **No TypeScript `enum`** — use `as const` unions or objects
- **`'use client'`** only when hooks/browser APIs/client libs are needed
- **`cn()`** from `@/lib/utils` for Tailwind class composition — never raw template literals
- **`cva`** for variant components only where the pattern already exists
- **sonner `toast`** for user-facing feedback; `console.error` for dev diagnostics
- **Unused vars** = ESLint error unless prefixed `_`

## Working Agreement

- Check subtree AGENTS.md before editing firmware or Python scripts
- Make the smallest reasonable change matching existing patterns
- Prefer helper extraction over broad rewrites in `features/production-flow/`
- Run `pnpm lint` + `npx tsc --noEmit` after TS changes
- Run `pnpm build` after route, config, or shared infra changes
- Manual browser QA for UI changes (no automated tests)
- Do not introduce a new framework or major pattern for a local fix
