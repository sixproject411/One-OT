# AGENTS.md

## Overview

- **Project**: OT-UPA-Insight — IoT monitoring and production management portal for PT Ultra Prima Abadi (OT Group) Pandaan factory
- **Stack**: Next.js 16.1.3 App Router, React 19.2.3, TypeScript strict, Tailwind CSS v4, Shadcn UI (new-york), Firebase 12.8.0 (Auth + Firestore + RTDB + Storage), Sentry 10.57.0, Vercel AI SDK 6.0.69
- **Package manager**: `pnpm` only — you use `pnpm install`, `pnpm add`, you do not use npm or yarn
- **Root redirect**: `/` → `/projects` (server component at `app/page.tsx:4`)
- **Ports**: `pnpm dev` on :3113, `pnpm start` on :3114

## Codebase Index Policy

This project uses `opencode-codebase-index` 0.8. Use codebase index tools before broad grep/read when you explore unfamiliar code, trace a feature, or prep a refactor.

### Preferred investigation flow

1. `codebase_peek` — low-token location discovery
2. `codebase_search` — conceptual or behavior-based queries
3. `implementation_lookup` — authoritative implementations
4. `call_graph` — trace callers/callees
5. Read only the top relevant files after retrieval
6. Use `grep`/ripgrep for exact identifiers, strings, constants, route names, collection names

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
- Directory moves or renames
- Many generated files

Use `index_codebase` with `force: true` only after you change embedding provider or model or when search results look stale.

<<<<<<< HEAD
## Primary Documentation Pairs

Six top-level areas define project boundaries. Read both files before changing that area:

| Location | Human overview | Agent guide |
|----------|----------------|-------------|
| `/` | `README.md` | `AGENTS.md` |
| `app/` | `app/README.md` | `app/AGENTS.md` |
| `features/` | `features/README.md` | `features/AGENTS.md` |
| `firebase/` | `firebase/README.md` | `firebase/AGENTS.md` |
| `firmware/` | `firmware/README.md` | `firmware/AGENTS.md` |
| `scripts/` | `scripts/README.md` | `scripts/AGENTS.md` |

Supporting guides: `features/apar-management/{README.md,AGENTS.md}` and `scripts/python/{README.md,AGENTS.md}` apply only within those subtrees.

Nested `AGENTS.md` files add rules for their subtree. When rules conflict, use the nearest applicable guide; explicit user instructions take precedence. Verification scope is defined centrally in this file. Nested guides may add domain-specific checks, but generic verification references do not require repository-wide commands after every edit.
=======
## Subtree Agent Guides

Eight exist. Read applicable guide before touching its subtree:

| Location | When you read it |
|----------|-------------|
| `firmware/AGENTS.md` | You edit any firmware (Arduino/ESP32) code |
| `scripts/python/AGENTS.md` | You edit Python scripts (sanitizer, BSBB, BSBK, LHP) |
| `app/AGENTS.md` | You edit routes, layouts, or API handlers |
| `features/AGENTS.md` | You edit feature modules |
| `features/apar-management/AGENTS.md` | You edit APAR code or docs |
| `firebase/AGENTS.md` | You edit Firebase config, rules, or indexes |
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

## Setup and Commands

```bash
pnpm install
# No .env.example ships. You create .env.local by hand with NEXT_PUBLIC_FIREBASE_* plus optional AI keys.
pnpm dev        # dev server on :3113
pnpm build      # production build
pnpm start      # prod server on :3114
pnpm lint       # ESLint flat config (eslint.config.mjs)
npx tsc --noEmit  # TypeScript strict check
```

### Migration and Deploy Scripts

```bash
pnpm migrate:projects                    # wipe and reseed 4 base projects (lib/firebase/seed-projects.ts)
pnpm migrate:production-flow-monthly     # migrate "latest" docs to per-monthKey docs
pnpm seed:quick-attendance               # seed Quick Attendance master data

pnpm deploy:firebase                     # deploy firestore, database, storage (project ot-upa-insight)
pnpm deploy:firebase:rules               # deploy only rules
pnpm deploy:firebase:dry                 # dry run
```

<<<<<<< HEAD
## Verification Policy

This policy applies to every agent and subtree in this repository. Use the smallest verification that can prove the relevant change. Expand verification at logical integration boundaries, not after every small edit.

### Verification Scope

- Prefer a focused unit or integration test for changed behavior.
- Prefer linting affected files or packages when the tooling supports it.
- Prefer typechecking the affected package or project scope.
- Do not run repository-wide lint, build, or test commands after every small edit.
- Treat a task's “full suite” as the suite covering that task unless the controller explicitly requests repository-wide validation.

Use this progression:

```text
small change          → focused verification
integration boundary  → broader verification
final state            → full verification when appropriate
```

### Agent Responsibilities

- **Investigator/scout:** Read-only location and dependency analysis. Avoid full lint, build, and test runs.
- **Builder/implementer:** Make the requested change and run focused verification that covers it. A repository-wide command requires explicit justification.
- **Reviewer:** Inspect the diff, correctness, specification conformity, maintainability, and reported evidence. Do not repeat an identical verification command only to confirm the implementer's report. Run a focused check only when a concrete doubt remains unanswered. Recommend heavy validation to the controller instead of running it by default.
- **Fixer/implementer:** After a review finding, fix the affected code and rerun verification covering that fix. The reviewer then checks the new diff and evidence.
- **Controller/main agent:** Aggregate task results and own broader integration verification and final completion.

### Verification Evidence Reuse

Treat verification evidence as:

```text
command + relevant source state + result
```

Reuse evidence when the relevant source state has not changed. Do not rerun an identical command without a concrete reason. Mark evidence stale when a relevant source, configuration, generated output, or dependency changes, then rerun the verification that covers the changed area.

### Logical Batches and Risk

For related changes A, B, and C, use targeted verification during implementation, broader verification after the logical batch, and a final gate when the integrated state is ready.

Copy or text changes, simple styling, local renames, comments, metadata, and similarly low-risk edits do not automatically require a production build. Use broader verification when a change can affect compilation, routing, generated output, schemas, bundling, shared infrastructure, or integration behavior.

### Controller-Owned Full Verification

Run repository-wide verification at a meaningful boundary:

1. after related changes form a logical batch;
2. after a logical task is complete;
3. before final completion;
4. before commit or pull request when the workflow requires it;
5. after later changes invalidate earlier evidence.

Choose commands from `package.json`, workspace structure, and CI configuration. This project exposes `pnpm lint`, `pnpm typecheck`, `pnpm typecheck:all`, and `pnpm build`. It has no `pnpm test` script. Node tests run with `pnpm exec tsx --test`; Gmail tools use their documented pytest command; analysis scripts under `scripts/analyze/` provide focused regression checks. Do not assume every final gate needs every available command.

### Review/Fix Loop

Use this sequence:

```text
review finding
    ↓
implementer fixes it
    ↓
implementer reruns covering verification
    ↓
reviewer checks diff and evidence
```

Do not run a full suite for every review or fix round when the change only affects a narrower area. The controller may run repository-wide verification at the next integration boundary.
=======
## Verification Order (no test suite)

No JavaScript test script is configured. Node tests exist across app/features/scripts and run with `pnpm exec tsx --test`; Gmail tools have pytest tests. Analysis scripts in `scripts/analyze/*.ts` act as ad-hoc regression — run them with `tsx scripts/analyze/<name>.ts`.

After you change TypeScript:
1. `pnpm lint`
2. `npx tsc --noEmit`
3. `pnpm build` (when you touch routes, config, or shared infra)
4. Manual browser QA on `pnpm dev` (no automated UI tests)

For a single file fast check you run `npx tsc --noEmit --skipLibCheck` scoped to that file, but you still run full `npx tsc --noEmit` before you claim done.
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

## Architecture Essentials

### Routes

| Pattern | Notes |
|---------|-------|
| `/` → redirect to `/projects` | Server component redirect at `app/page.tsx` |
| `/auth/*` | Outside dashboard group, own layout with theme toggle (`app/auth/layout.tsx`) |
| `/(dashboard)/*` | Route group — `/projects`, `/admin/*`, `/chat`, `/help`, `/profile`, `/activity`, `/about` |
| `/projects/[id]` | Dynamic project dashboard, dispatcher at `app/(dashboard)/projects/[id]/page.tsx:41` for 11 feature branches |
| `/offline` | PWA offline fallback |
| `/apar/[serialNumber]` | Authenticated APAR field route outside dashboard shell |
| `/projects/[id]/[gatewayId]/[nodeId]` | Node detail, wired for tray-watcher |
| `/admin/*` | Wrapped in `AdminRoute` guard (`app/(dashboard)/admin/layout.tsx`) |
| `/help/articles/[slug]` | Help article detail |
| `/api/chat` | POST — AI chat streaming |
| `/api/ai/provider-models` | GET — list models per provider with 10-minute cache |
| `/api/health` | GET — health check |
| `/api/apar/recap-template` | GET — APAR recap workbook template |

The app has 11 `loading.tsx`, 6 `error.tsx`, and 5 `not-found.tsx` boundaries. These are intentional Next.js App Router conventions.

### Firebase

- **Client SDK only** — no Firebase Admin SDK in the repo
- Config via `NEXT_PUBLIC_FIREBASE_*` env vars, init at `lib/firebase/config.ts:18` (singleton `getApps() ? getApp() : initializeApp`)
- **Firestore**: metadata — `users/{uid}`, `projects/{projectId}`, `positions/{id}`, `projects/{id}/activity/{logId}`, all `production-flow` collections per-monthKey, `settings/ai-providers`, `ai-provider-models/{provider}`
- **Realtime Database**: live IoT — `tray-watcher` gateways, `cooler-monitor`, `energy-monitoring` via `lib/firebase/rtdb.ts`
- **Storage**: daily-report photos and videos at `projects/{projectId}/daily-report/{monthKey}/{dateKey}/{photos|videos|thumbnails}/{file}`, 10 MB limit plus mime check (`firebase/storage.rules`)
- **Rules**: APAR Firestore paths use authenticated and role-aware rules in `firebase/firestore.rules:24`; non-APAR catchalls remain open for development. RTDB remains open at `firebase/database.rules.json:3`. Tighten non-APAR rules before production.
- Auth: email and password, profile persisted to `users/{uid}` with role-based guards (`components/auth/protected-route.tsx`, `admin-route.tsx`, `project-access-route.tsx`)

### Domains by directory

| Directory | Role | Scale |
|-----------|------|-------|
| `features/production-flow/` | OEE, EEPE, LHP, MPP, BP/BS, Plan-vs-Actual, RP Wafer, SIC Board, weekly, daily-report, item mapping, master data | 278 files (75 tsx), largest domain |
| `features/tray-watcher/` | Mesh tray tracking — gateways, nodes, history, crash logs | Realtime plus history |
| `features/cooler-monitor/` | Cooler status — LED state, remote power pulse | RTDB realtime |
| `features/energy-monitoring/` | PZEM-004T energy — V/A/W/kWh/Hz/PF plus cost | RTDB realtime plus history |
| `features/mixer-automation/` | Mixer dosing — valve and flow control | RTDB realtime, no history |
| `features/quick-attendance/` | Attendance — 10 data surfaces, master plus input | Firestore |
| `features/production-daily-report-form/` | Daily report — multi-line form, drafts, preview, attachments | Firestore plus Storage |
| `features/shift-report-builder/` | Shift report — HT/HK/HL staffing, WhatsApp export | Local plus Firestore draft |
| `features/technical-warehouse/` | Warehouse — spare parts and tools, transactions | Firestore |
| `features/yield-management-system/` | Yield — daily and weekly BS consolidation | Client-side Excel |

### Firmware and Web Boundary

- Firmware lives in `firmware/` — you never import it into the web app
- **Active**: `UPATrayWatcher V5`, `UPACoolerMonitor V4` (Bridge/Node/Repeater)
- **Deprecated**: `UPABiscuitCounter`, `UPAEnergyMonitoring` under `firmware/deprecated/`; active-device archives also exist under `firmware/UPATrayWatcher/deprecated/` and `firmware/UPACoolerMonitor/deprecated/`
- All ESP32-based, mesh (painlessMesh or custom UPAMesh), Firebase sync via Bridge node
- You follow `firmware/AGENTS.md` and `firmware/arduino-rules.md` for Arduino file rules: main `.ino` matches folder name, no subfolder `.ino`, library includes in `.ino` or `.h`, `firmware/libraries/` is READ-ONLY

### AI Integration (UPA-Bot)

- Chat at `/chat`, API at `POST /api/chat` (`app/api/chat/route.ts`)
- Providers: OpenAI, Google, Anthropic, OpenRouter, Groq via `lib/ai/providers.ts` plus Vercel AI SDK
- System prompt in Indonesian with OT Group context (`lib/ai/system-prompt.ts`), project contexts from `lib/ai/project-contexts/*.md`
- Models fetched from provider APIs with 10-minute in-memory cache (`lib/ai/provider-model-fetcher.ts`), persisted to `ai-provider-models/{provider}`
- Admin enables or disables providers and models in Firestore `settings/ai-providers` (`lib/firebase/ai-settings.ts`)
- Limits per provider live in `lib/ai/limits.ts`

## Conventions (non-obvious)

- **Imports**: `@/` absolute paths, `import type` for type-only
- **Files**: kebab-case (`cooler-monitor.tsx`, `use-local-storage.ts`)
- **No TypeScript `enum`** — you use `as const` unions or objects
- **`'use client'`** only when hooks, browser APIs, or client libs need it
- **`cn()`** from `@/lib/utils` for Tailwind class composition — you never use raw template literals
- **`cva`** for variant components only where the pattern already exists
- **sonner `toast`** for user feedback; `console.error` for dev diagnostics
- **Unused vars** = ESLint error unless you prefix `_`
- **Package manager**: `pnpm` only — you do not run `npm install` or `yarn`

## Working Agreement

### Always Do

- You read subtree AGENTS.md before you touch firmware or Python scripts
- You make the smallest change that matches existing patterns
- You prefer helper extraction over broad rewrites in `features/production-flow/`
<<<<<<< HEAD
- You run verification appropriate to the changed scope after TypeScript changes
- You evaluate broader verification after route, config, or shared infrastructure changes
=======
- You run `pnpm lint` plus `npx tsc --noEmit` after TS changes
- You run `pnpm build` after route, config, or shared infra changes
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
- You QA UI changes in `pnpm dev` (no automated tests)

### Ask First

- You change a public API signature or add a production dependency
- You run a release, migration, or destructive DB command (`migrate:projects` wipes projects, `migrate:production-flow-monthly` rewrites docs)
- You touch `firebase/*.rules` or `firebase/*.json` deployments
- You add a new framework or major pattern for a local fix

### Never Do

- You never commit `.env`, `.env.local`, API keys, or secrets
- You never edit `firmware/libraries/` or vendored code — that tree is READ-ONLY
- You never import `firmware/` into the web app
- You never run `pnpm deploy:firebase*` without explicit approval
- You never introduce a new framework for a local fix

<<<<<<< HEAD
Do not claim final completion without appropriate evidence. Reuse valid implementer evidence during review; the controller runs the final gate before final completion.
=======
Do not skip the verification order. You run the checks before you claim done.
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
