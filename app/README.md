# app/

Next.js 16 App Router for OT-UPA-Insight. Root layout hosts theme and auth, route groups split auth from dashboard, and the dashboard group hosts the sidebar. The app has 11 loading, 6 error, and 5 not-found boundaries.

`/` redirects to `/projects`. All authenticated routes live under `/(dashboard)`. API routes live under `/api`.

---

## Structure

```
app/
├── README.md                              # this file: route map and guards
├── AGENTS.md                              # agent boundaries for this subtree
├── layout.tsx                             # RootLayout: html lang=id, Geist_Mono, Theme, Auth, Toaster
├── page.tsx                               # server redirect "/" -> "/projects"
├── globals.css                            # Tailwind v4 + oklch theme + --radius 0.75rem
├── error.tsx                              # client fallback "This page could not be loaded" backHref=/projects
├── global-error.tsx                       # client shell fallback with html/body inline, captureException, retry
├── not-found.tsx                          # server 404 FileSearch -> Back to Projects
├── favicon.ico
├── auth/                                  # outside (dashboard), own layout
│   ├── layout.tsx                         # ModeToggle top-right absolute
│   ├── loading.tsx -> LoadingSkeleton
│   ├── error.tsx -> ErrorStateCard backHref=/auth/login
│   ├── not-found.tsx -> Back to Login
│   ├── login/page.tsx                     # LoginForm ?from safe regex ^/(?!/)
│   ├── register/page.tsx                  # RegisterForm
│   └── forgot-password/page.tsx           # ForgotPasswordForm
├── (dashboard)/                           # route group, URL invisible
│   ├── layout.tsx                         # SidebarLayout(SidebarProvider+AppSidebar+header 14/16 + DashboardLayout->ProtectedRoute + OfflineBanner + footer mailto)
│   ├── loading.tsx -> DashboardPageSkeleton
│   ├── error.tsx -> "Dashboard unavailable" px-4 pb-10 pt-6
│   ├── not-found.tsx -> missing Resource card
│   ├── projects/
│   │   ├── page.tsx                       # hub, favorites, search q, pagination 6/page, archived adminOnly
│   │   ├── loading.tsx -> ProjectsPageSkeleton
│   │   ├── [id]/page.tsx                  # dispatcher 11 branches getProjectById + ProjectAccessRoute adminOnly if archived
│   │   ├── input-laporan-teknik/catat/[jenis]/page.tsx # technical entry forms LKM/PM/meter, project access guard
│   │   ├── input-laporan-teknik/mesin/page.tsx         # master data mesin CRUD, project access guard
│   │   ├── input-laporan-teknik/riwayat-mesin/page.tsx # full-page machine history, chart, A5 print
│   │   ├── [id]/loading.tsx -> ProjectDashboardSkeleton
│   │   ├── [id]/error.tsx -> "Project dashboard failed" backHref=/projects
│   │   ├── [id]/[gatewayId]/page.tsx      # TrayWatcherGatewayDetail, check tray-watcher else notFound()
│   │   └── [id]/[gatewayId]/[nodeId]/page.tsx # TrayWatcherNodeDetail, nested node route
│   ├── admin/
│   │   ├── layout.tsx                     # Shield Admin badge + AdminRoute
│   │   ├── loading.tsx -> AdminSectionSkeleton
│   │   ├── error.tsx -> "Admin section unavailable" backHref=/admin/projects
│   │   ├── not-found.tsx -> Admin Resource Missing -> /admin/projects
│   │   ├── projects/page.tsx              # ProjectStatusTable + seed-projects
│   │   ├── users/page.tsx                 # Tabs Users/Positions + seed-positions
│   │   └── ai-settings/page.tsx           # AIProviderSettings
│   ├── about/page.tsx                     # server Tabs OT Group/UPA/Project
│   ├── chat/
│   │   ├── page.tsx                       # ChatInterface initialPreference= userProfile.aiPreference ?? DEFAULT
│   │   └── loading.tsx -> ChatPageSkeleton
│   ├── profile/
│   │   ├── page.tsx                       # Grid 1.1fr/0.9fr ProfileView + Edit + ChangePassword
│   │   └── loading.tsx -> ProfilePageSkeleton
│   ├── settings/
│   │   ├── page.tsx                       # FontSizeSettings + AISettings
│   │   └── loading.tsx -> SettingsPageSkeleton
│   ├── activity/
│   │   ├── page.tsx                       # subscribeActivityLog limit 200, scoped, search, pagination 10, export XLSX admin
│   │   └── loading.tsx -> ActivityPageSkeleton
│   └── help/
│       ├── page.tsx                       # Tabs FAQ/Knowledge/Support + HelpSearch useState searchQuery
│       ├── loading.tsx -> HelpPageSkeleton
│       ├── not-found.tsx -> Back to Help
│       ├── articles/layout.tsx            # pass-through
│       └── articles/[slug]/
│           ├── page.tsx                   # client useEffect resolve params, kbData.find else notFound(), role gate
│           ├── loading.tsx -> ArticlePageSkeleton
│           └── error.tsx -> "Article unavailable" fullScreen backHref=/help
└── api/
    ├── chat/route.ts                      # POST streamText maxDuration 60 provider and model enabled checks
    ├── ai/provider-models/route.ts        # GET ?provider= validated AI_PROVIDERS cache public max-age 600
    └── health/route.ts                    # GET {ok:true} no-store
```

Empty placeholder `app/help/` exists without routes. Treat it as dead, use `app/(dashboard)/help/`.

---

## Architecture

```mermaid
flowchart TB
    Root["app/layout.tsx\nRootLayout\nGeist_Mono + ThemeProvider ot-upa-theme + ConnectionStatusProvider + AuthProvider + Toaster"] --> AuthGroup["app/auth/layout.tsx\nAuthLayout\nModeToggle"]
    AuthGroup --> Login["auth/login page\n?from regex"] & Register["auth/register"] & Forgot["auth/forgot-password"]
    Root --> DashGroup["app/(dashboard)/layout.tsx\nSidebarLayout + DashboardLayout\nAppSidebar + header + OfflineBanner"]
    DashGroup --> PR["ProtectedRoute\nuseAuth loading/user/error\nredirect /auth/login?from=pathname+search"]
    PR --> Hub["projects/page.tsx\nhub favorites search"]
    PR --> Dispatch["projects/[id]/page.tsx\n11 branches + ProjectAccessRoute\nadminOnly if archived"]
    PR --> GW["projects/[id]/[gatewayId]/page.tsx\nTrayWatcherGatewayDetail\ncheck tray-watcher else notFound()"]
    PR --> NodeDetail["projects/[id]/[gatewayId]/[nodeId]/page.tsx\nTrayWatcherNodeDetail"]
    PR --> Admin["admin/layout.tsx\nAdminRoute isAdmin else /projects\nadmin/* 3 pages"]
    PR --> Chat["chat/page.tsx\nChatInterface"] & Profile["profile/page.tsx"] & Activity["activity/page.tsx\nscoped 200"] & Help["help/page.tsx + articles/[slug]"]
    PR --> About["about/page.tsx\nserver tabs"]
    Root --> APIChat["api/chat POST\nprovider/model checks + buildSystemPrompt"] & APIModels["api/ai/provider-models GET"] & Health["api/health GET"]
```

---

## Route Table

| Path | File | Type | Guard | Notes |
|------|------|------|-------|-------|
| `/` | `app/page.tsx:1` | server redirect | none | `redirect("/projects")` |
| `/auth` | `app/auth/layout.tsx:1` | layout | none | `ModeToggle` absolute |
| `/auth/login` | `app/auth/login/page.tsx:1` | client | redirect if authed, `?from` regex `^/(?!/)` | `LoginForm redirectTo` |
| `/auth/register` | `app/auth/register/page.tsx:1` | client | redirect if authed | `RegisterForm` |
| `/auth/forgot-password` | `app/auth/forgot-password/page.tsx:1` | client | redirect if authed | `ForgotPasswordForm` |
| `/offline` | `app/offline/page.tsx:1` | server | none | PWA offline fallback |
| `/apar/[serialNumber]` | `app/apar/[serialNumber]/page.tsx:9` | server | `ProtectedRoute` | APAR field route outside dashboard |
| `/projects` | `app/(dashboard)/projects/page.tsx:1` | client | `ProtectedRoute` | hub, 6 per page, archived adminOnly |
| `/projects/[id]` | `app/(dashboard)/projects/[id]/page.tsx:1` | server async | `ProtectedRoute` + `ProjectAccessRoute` | 12 branches, `getProjectById` else `notFound()` else throw |
| `/projects/input-laporan-teknik/catat/[jenis]` | `app/(dashboard)/projects/input-laporan-teknik/catat/[jenis]/page.tsx:1` | server + client form | `ProtectedRoute` + `ProjectAccessRoute` | LKM, PM, gas/electricity/water meter capture |
| `/projects/input-laporan-teknik/mesin` | `app/(dashboard)/projects/input-laporan-teknik/mesin/page.tsx:1` | server + client page | `ProtectedRoute` + `ProjectAccessRoute` | master data mesin CRUD (create, edit, delete, status aktif) |
| `/projects/input-laporan-teknik/riwayat-mesin` | `app/(dashboard)/projects/input-laporan-teknik/riwayat-mesin/page.tsx:1` | server + client page | `ProtectedRoute` + `ProjectAccessRoute` | full-page machine history, LKM/PM only, chart, A5 landscape print |
| `/projects/power-monitoring/device/[deviceId]` | `app/(dashboard)/projects/[id]/device/[deviceId]/page.tsx:1` | server | `ProtectedRoute` + `ProjectAccessRoute` | Power device capability detail |
| `/projects/[id]/[gatewayId]` | `app/(dashboard)/projects/[id]/[gatewayId]/page.tsx:1` | server | `ProtectedRoute` | `TrayWatcherGatewayDetail` |
| `/projects/[id]/[gatewayId]/[nodeId]` | `app/(dashboard)/projects/[id]/[gatewayId]/[nodeId]/page.tsx:1` | server | `ProtectedRoute` | `TrayWatcherNodeDetail` |
| `/admin` | `app/(dashboard)/admin/layout.tsx:1` | layout | `ProtectedRoute` + `AdminRoute` | header Shield `Admin` badge |
| `/admin/projects` | `app/(dashboard)/admin/projects/page.tsx:1` | client | `AdminRoute` | `ProjectStatusTable` |
| `/admin/users` | `app/(dashboard)/admin/users/page.tsx:1` | client | `AdminRoute` | Tabs `Users` `Positions` |
| `/admin/ai-settings` | `app/(dashboard)/admin/ai-settings/page.tsx:1` | client | `AdminRoute` | `AIProviderSettings` |
| `/chat` | `app/(dashboard)/chat/page.tsx:1` | client | `ProtectedRoute` | `ChatInterface` |
| `/profile` | `app/(dashboard)/profile/page.tsx:1` | server and client mix | `ProtectedRoute` | `ProfileView` `ProfileEditForm` `ChangePasswordForm` `AISettings` `FontSizeSettings` |
| `/activity` | `app/(dashboard)/activity/page.tsx:1` | client | `ProtectedRoute` scoped | 200 logs, search, 10 per page, XLSX export admin |
| `/help` | `app/(dashboard)/help/page.tsx:1` | client | `ProtectedRoute` | FAQ Knowledge Support |
| `/help/articles/[slug]` | `app/(dashboard)/help/articles/[slug]/page.tsx:1` | client | `ProtectedRoute` + article `requiredRole` | `kbData.find` else `notFound()` lock screen when denied |
| `/about` | `app/(dashboard)/about/page.tsx:1` | server | `ProtectedRoute` | metadata `Tentang` tabs |
| `/api/chat` | `app/api/chat/route.ts:1` | POST | provider and model enabled | `streamText` `convertToModelMessages` `maxDuration 60` |
| `/api/ai/provider-models` | `app/api/ai/provider-models/route.ts:1` | GET `?provider=` | none | `getProviderModelsFromApi` `Cache-Control: public, max-age=600` |
| `/api/health` | `app/api/health/route.ts:1` | GET | none | `{ok:true}` `Cache-Control: no-store` |
| `/api/apar/recap-template` | `app/api/apar/recap-template/route.ts:1` | GET | none | APAR recap workbook template |
| `/api/laporan-teknik/storage-status` | `app/api/laporan-teknik/storage-status/route.ts:1` | GET | Firebase ID token | `meta/storage-usage` read-only for upload guard |
| `/api/cron/sync-laporan-teknik` | `app/api/cron/sync-laporan-teknik/route.ts:1` | GET | `CRON_SECRET` | Google sync then capacity-based photo retention |

Dispatcher `app/(dashboard)/projects/[id]/page.tsx:41` has 12 feature branches: `tray-watcher`, `mixer-automation`, `production-daily-report-form`, `production-flow`, `cooler-monitor`, `energy-monitoring`, `yield-management-system`, `technical-warehouse`, `shift-report-builder`, `quick-attendance`, `apar-management`, `power-monitoring`, fallback `DashboardPlaceholder`.

---

## Guards

| Guard | File | Check | Redirect |
|-------|------|-------|----------|
| `ProtectedRoute` | `components/auth/protected-route.tsx:1` | `useAuth` `loading` `user` `error` `!loading && !user` | `router.push(/auth/login?from=encodeURIComponent(pathname+search))` shows `LoadingSkeleton` while loading or redirect, `AuthErrorCard` on error |
| `AdminRoute` | `components/auth/admin-route.tsx:1` | `useRole` `isAdmin` `!loading && !isAdmin` | `toast.error` + `router.push(/projects)` |
| `ProjectAccessRoute` | `components/auth/project-access-route.tsx:1` | `useAuth userProfile` `useRole isAdmin` `allowedUserIds` `adminOnly` `searchParams from` `backHref = from if ^/projects else /projects`. Order: 1) loading skeleton 2) error card 3) `adminOnly && !isAdmin` lock `"Admin Access Required"` 4) `allowedUserIds.length && !isAdmin && uid not in list` lock `"Access Restricted"` | per-project, used only in `[id]/page.tsx:1` with `adminOnly = status==="archived"` |
| Auth self-guard | `app/auth/login/page.tsx:1` `register` `forgot-password` | `!loading && user` | `router.push(redirectTo \|\| "/")` login validates `?from` with `^/(?!/)` |
| Article role | `app/(dashboard)/help/articles/[slug]/page.tsx:52` | `article.requiredRole === "user" \|\| role==="admin"` | lock screen |

Gateway `[gatewayId]` and `[nodeId]` pages do not use `ProjectAccessRoute`, they only verify `project.id==="tray-watcher"` else `notFound()`.

---

## Loading, Error, Not-Found

| Segment | `loading.tsx` | `error.tsx` | `not-found.tsx` |
|---------|---------------|-------------|-----------------|
| `app/` root | - TopLoader | `app/error.tsx:1` client `ErrorStateCard backHref=/projects fullScreen` | `app/not-found.tsx:1` server `FileSearch -> Back to Projects` |
| `app/global-error.tsx:1` | - | shell fallback `html/body` inline `captureException` `AlertTriangle` retry + Back | - |
| `app/auth` | `app/auth/loading.tsx:1` `LoadingSkeleton` | `app/auth/error.tsx:1` `ErrorStateCard backHref=/auth/login fullScreen` | `app/auth/not-found.tsx:1` `Back to Login` |
| `app/(dashboard)` | `app/(dashboard)/loading.tsx:1` `DashboardPageSkeleton` | `app/(dashboard)/error.tsx:1` `"Dashboard unavailable" px-4 pb-10 pt-6` | `app/(dashboard)/not-found.tsx:1` missing Resource card |
| `app/(dashboard)/projects` | `app/(dashboard)/projects/loading.tsx:1` `ProjectsPageSkeleton` | bubbles to `(dashboard)/error` | bubbles to `(dashboard)/not-found` |
| `app/(dashboard)/projects/[id]` | `app/(dashboard)/projects/[id]/loading.tsx:1` `ProjectDashboardSkeleton` | `app/(dashboard)/projects/[id]/error.tsx:1` `"Project dashboard failed" backHref=/projects` | `notFound()` triggers parent not-found |
| `app/(dashboard)/projects/[id]/[gatewayId]` | none | bubbles to `[id]/error` | `notFound()` when not `tray-watcher` |
| `app/(dashboard)/projects/[id]/[gatewayId]/[nodeId]` | none | bubbles to `[id]/error` | bubbles |
| `app/(dashboard)/admin` | `app/(dashboard)/admin/loading.tsx:1` `AdminSectionSkeleton` | `app/(dashboard)/admin/error.tsx:1` `"Admin section unavailable" backHref=/admin/projects` | `app/(dashboard)/admin/not-found.tsx:1` `Admin Resource Missing -> /admin/projects` |
| `app/(dashboard)/help` | `app/(dashboard)/help/loading.tsx:1` `HelpPageSkeleton` | bubbles to `(dashboard)/error` | `app/(dashboard)/help/not-found.tsx:1` `Back to Help` |
| `app/(dashboard)/help/articles/[slug]` | `app/(dashboard)/help/articles/[slug]/loading.tsx:1` `ArticlePageSkeleton` | `app/(dashboard)/help/articles/[slug]/error.tsx:1` `"Article unavailable" fullScreen backHref=/help` | `notFound()` on missing `kbData.find` |
| `app/(dashboard)/chat` | `app/(dashboard)/chat/loading.tsx:1` `ChatPageSkeleton` | bubbles | bubbles |
| `app/(dashboard)/profile` | `app/(dashboard)/profile/loading.tsx:1` `ProfilePageSkeleton` | bubbles | bubbles |
| `app/(dashboard)/activity` | `app/(dashboard)/activity/loading.tsx:1` `ActivityPageSkeleton` | bubbles | bubbles |

11 `loading.tsx`, 6 `error.tsx`, and 5 `not-found.tsx` files follow Next.js 16 App Router conventions. `loading.tsx` scopes to the segment, `error.tsx` catches the nearest boundary, `notFound()` triggers the nearest `not-found.tsx`, and `global-error.tsx` replaces `html` and `body` when `app/layout.tsx:1` crashes.

---

## Root Layout Chain

```
app/layout.tsx:1 RootLayout
  html lang=id
  Geist_Mono + --font-size-scale 81.25% default from ot-upa-font-size
  NextTopLoader + ThemeProvider(storageKey=ot-upa-theme default light)
  + ConnectionStatusProvider + AuthProvider + Toaster + OfflineBanner in (dashboard)
  -> app/auth/layout.tsx:1 AuthLayout (ModeToggle absolute)
  -> app/(dashboard)/layout.tsx:1 SidebarLayout(SidebarProvider + AppSidebar + header h-14 sm:h-16 + DashboardLayout->ProtectedRoute + footer mailto:sixproject411@gmail.com)
     hides sidebar when pathname.startsWith("/auth") components/sidebar-layout.tsx:1
```

---

## Conventions

- **Route group:** `(dashboard)` does not affect URL. Keep authenticated routes inside it so one `ProtectedRoute` wraps all.
- **File names:** `kebab-case` pages, `loading.tsx` `error.tsx` `not-found.tsx` in lowercase without capitals per Next.js.
- **`use client`:** Use only when hooks, browser APIs, or UI libs need it. Keep layouts and redirects as server components.
- **`cn()`:** Compose Tailwind with `cn()` from `lib/utils.ts:1`, never raw template strings. `cva` only where it already exists.
- **`toast`:** User feedback through `sonner toast`, dev diagnostics through `console.error`.
- **No enum:** Use `as const` unions.
- **Imports:** Absolute `@/` plus `import type` for type-only.
- **Package manager:** `pnpm` only.
- **Ports:** `pnpm dev` on `3113`, `pnpm start` on `3114`.
- **Metadata base:** `https://upapdn.homes` from `app/layout.tsx:1`.

---

## API Contracts

| Method | Path | Request | Response |
|--------|------|---------|----------|
| POST | `/api/chat` `app/api/chat/route.ts:1` | `{messages, provider, model}` validates `AI_PROVIDERS` `isProviderEnabled` `isModelEnabled` `getProviderModelsFromApi` `buildSystemPrompt` | `streamText` stream, `maxDuration 60` |
| GET | `/api/ai/provider-models?provider=xxx` `app/api/ai/provider-models/route.ts:1` | `query ?provider=` validates against `AI_PROVIDERS` | `{models: AIModel[]}` with `Cache-Control: public, max-age=600` |
| GET | `/api/health` `app/api/health/route.ts:1` | none | `{ok:true}` `Cache-Control: no-store` |

---

## Add a New Route

1. Create `app/(dashboard)/<segment>/page.tsx`. Use server component when you only fetch and redirect, use client when you need hooks or dashboard UI.
2. Wrap with guards: `(dashboard)` already gives `ProtectedRoute`. Add `AdminRoute` through `app/(dashboard)/admin/layout.tsx:1` when the segment is admin-only. Add `ProjectAccessRoute` only for project-scoped segments.
3. Add `app/(dashboard)/<segment>/loading.tsx` that returns a skeleton from `components/ui/page-loading.tsx:1` with matching dimensions so navigation does not shift.
4. Add `app/(dashboard)/<segment>/error.tsx` as client with `ErrorStateCard` and `backHref`. Keep it inside the segment so a failure does not blank the whole dashboard.
5. Add `app/(dashboard)/<segment>/not-found.tsx` when `page.tsx` calls `notFound()`. Use `FileSearch` or per-segment messaging.
6. Register in docs: add a row to the route table in this file and update `features/AGENTS.md:1` when the route feeds a feature.

---

## Verification

No JavaScript test script ships with `app/`. Node tests run with `pnpm exec tsx --test`; `scripts/analyze/*.ts` act as ad-hoc regression.

After you change TypeScript in `app/`:

```bash
pnpm lint
npx tsc --noEmit
pnpm build   # when you touch routes, layout, or shared infra
```

Manual browser QA on `pnpm dev` port `3113`.

---

## Known Gaps

- `app/(dashboard)/projects/[id]/[gatewayId]` and `[nodeId]` have no dedicated `loading.tsx` or `error.tsx`, they bubble to `[id]`. Add segment skeletons when gateway navigation feels slow.
- `app/(dashboard)/help/page.tsx:1` has no `error.tsx`. Bubbles to `(dashboard)/error` but help deserves its own boundary when search or tabs fail.
- `app/(dashboard)/about/page.tsx:1` has no `loading.tsx` or `error.tsx`. It is server-only static today, so skeletons stay optional until it fetches.
- Top-level `app/help/` folder contains empty placeholders. It carries no route, ignore it and keep help under `(dashboard)/help`.
- `ProjectAccessRoute` runs inside `page.tsx`, not in layout. That means loading shows before the access check. Move it to a layout when the check feels slow.

---

## Related Docs

- `features/README.md:1` feature registry and Firebase inventory that `app/(dashboard)/projects/[id]/page.tsx:41` dispatches
- `AGENTS.md:1` at root for verification order and deploy prohibitions
- `firebase/README.md:1` Firestore collections and RTDB paths used through `app/`
- `components/auth/protected-route.tsx:1` `admin-route.tsx:1` `project-access-route.tsx:1` `components/sidebar-layout.tsx:1` `components/dashboard-layout.tsx:1`
- `AGENTS.md` in this folder for agent rules inside `app/`
- `context7` `Next.js 16 App Router file conventions`, `exa` `meteoraweb` `samioda` `dev.to App Router best practices 2026`, `nextjs.org not-found` file docs

---

## Contact

Engineering (Project/RnD), PT Ultra Prima Abadi, Pandaan. For route changes, update `app/(dashboard)/projects/[id]/page.tsx:41` dispatcher, then run `pnpm build` to verify the new segment.
