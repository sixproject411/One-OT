# AGENTS.md: App Subtree Agent Guide

**Scope:** This guide applies to all work inside the `app/` subtree. It covers Next.js 16 App Router routing, layouts, route groups, guards, and file conventions. It does not repeat root verification steps.

> **See `../AGENTS.md` at the project root for `pnpm lint` `npx tsc --noEmit` `pnpm build` and `pnpm only` rules.**
> **See `README.md` in this folder for route tables, guard matrix, loading and error inventory, and `add new route` steps.**
> **See `../features/README.md:1` for the feature dispatcher that `app/(dashboard)/projects/[id]/page.tsx:41` hosts.**

---

## Directory Map

| Path | Contents | When you touch it |
|------|----------|-------------------|
| `layout.tsx:1` + `page.tsx:1` + `globals.css:1` + `error.tsx:1` + `global-error.tsx:1` + `not-found.tsx:1` | Root shell, redirect, theme, errors | theme, metadata, root redirect, global fallbacks |
| `auth/layout.tsx:1` | Auth group layout `ModeToggle` absolute | auth chrome only |
| `auth/login/page.tsx:1` `register` `forgot-password` | Client self-guarded auth pages `?from` regex `^/(?!/)` | auth flows, redirect logic |
<<<<<<< HEAD
| `(dashboard)/layout.tsx:1` | `SidebarLayout` + `DashboardLayout` -> `ProtectedRoute` + `OfflineBanner` + footer `mailto:sixproject411@gmail.com` | sidebar, header, footer, offline banner |
=======
| `(dashboard)/layout.tsx:1` | `SidebarLayout` + `DashboardLayout` -> `ProtectedRoute` + `OfflineBanner` + footer `mailto:iwan.dwp@gmail.com` | sidebar, header, footer, offline banner |
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
| `(dashboard)/projects/` | Hub `page.tsx:1` + `loading.tsx:1` | projects grid, favorites, search, pagination 6 per page |
| `(dashboard)/projects/[id]/page.tsx:41` | Dispatcher 11 branches + `ProjectAccessRoute` `adminOnly if archived` + `getProjectById` `notFound` throw | new feature registration, access checks |
| `(dashboard)/projects/[id]/[gatewayId]/page.tsx:1` and `(dashboard)/projects/[id]/[gatewayId]/[nodeId]/page.tsx:1` | Nested tray-watcher routes `TrayWatcherGatewayDetail` `NodeDetail` `check project.id==="tray-watcher"` | gateway and node detail |
| `(dashboard)/admin/` | `layout.tsx:1` `Shield` + `AdminRoute` + 3 pages `projects` `users` `ai-settings` + `loading/error/not-found` | admin tables and AI settings |
| `(dashboard)/help/` | `page.tsx:1` Tabs FAQ Knowledge Support + `[slug]/page.tsx:1` client `kbData.find` + role gate | help KB |
| `(dashboard)/chat/profile/activity/about/` | Domain pages `chat/loading` `profile/loading` `activity/loading` `about` server | domain entry points |
| `api/chat/route.ts:1` `api/ai/provider-models/route.ts:1` `api/health/route.ts:1` `api/apar/recap-template/route.ts:1` | POST chat streaming `maxDuration 60` GET provider-models cache 600 GET health no-store GET APAR recap template | API behavior |
| `help/` top-level | Empty placeholders | ignore, keep help under `(dashboard)/help` |

---

## Route Groups and Layouts

- `(dashboard)` is a route group, it disappears from URLs. Keep all authenticated pages inside it so a single nesting gives you one guarded shell. Do not create a parallel `(private)` group that duplicates the same path.
- `app/layout.tsx:1` is the only root layout. It owns `html lang=id` `Geist_Mono` `--font-size-scale 81.25%` default `ThemeProvider storageKey=ot-upa-theme default light` `ConnectionStatusProvider` `AuthProvider` `Toaster`. Do not add sidebar or protected UI here, that belongs to `(dashboard)/layout.tsx:1`.
<<<<<<< HEAD
- `app/(dashboard)/layout.tsx:1` composes `SidebarLayout` `SidebarProvider` `AppSidebar` `header h-14 sm:h-16` plus `OfflineBanner` plus `DashboardLayout` that wraps children with `ProtectedRoute`. Keep header height stable and keep the footer `mailto:sixproject411@gmail.com`.
=======
- `app/(dashboard)/layout.tsx:1` composes `SidebarLayout` `SidebarProvider` `AppSidebar` `header h-14 sm:h-16` plus `OfflineBanner` plus `DashboardLayout` that wraps children with `ProtectedRoute`. Keep header height stable and keep the footer `mailto:iwan.dwp@gmail.com`.
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
- `app/auth/layout.tsx:1` stays minimal with `ModeToggle` absolute. Do not add `ProtectedRoute` here, auth pages guard themselves with `useAuth` redirect.
- `app/(dashboard)/admin/layout.tsx:1` adds `AdminRoute` on top of the protected shell. Do not add `ProtectedRoute` a second time inside admin pages, the layout already provides it.
- Keep `components/sidebar-layout.tsx:1` `components/dashboard-layout.tsx:1` as thin wrappers. When you change sidebar visibility or header height, edit those components, not every `page.tsx`.

---

## Guards

| Guard | File | Scope | Rule |
|-------|------|-------|------|
| `ProtectedRoute` | `components/auth/protected-route.tsx:1` | `/(dashboard)/*` through `components/dashboard-layout.tsx:1` | `!loading && !user` pushes `router.push(/auth/login?from=encodeURIComponent(pathname+search))`. Shows `LoadingSkeleton` while loading or redirecting, `AuthErrorCard` on error. |
| `AdminRoute` | `components/auth/admin-route.tsx:1` | `/admin/*` through `admin/layout.tsx:1` | `useRole isAdmin` `!loading && !isAdmin` sends `toast.error` + `router.push(/projects)`. |
| `ProjectAccessRoute` | `components/auth/project-access-route.tsx:1` | `/projects/[id]/page.tsx:1` only `adminOnly= status==="archived"` `allowedUserIds` | Order matters: loading, error, `adminOnly && !isAdmin` lock `"Admin Access Required"` with `backHref = from if ^/projects else /projects`, then `allowedUserIds.length && uid not in list` lock `"Access Restricted"`. |
| Auth self-guard | `app/auth/login/page.tsx:1` `register` `forgot-password` | unauthenticated pages | `!loading && user` pushes `redirectTo \|\| "/"` with `?from` validated by `^/(?!/)`. |
| Article role | `app/(dashboard)/help/articles/[slug]/page.tsx:54` | `articles/[slug]` | `requiredRole === "user" \|\| role==="admin"` lock screen. |
| Project type guard | `[gatewayId]/page.tsx:1` `[nodeId]/page.tsx:1` | tray-watcher nested routes | `project.id==="tray-watcher"` else `notFound()`. |

When you add a new admin segment outside `admin/`, you must wrap it with `AdminRoute` explicitly. When you add a new unauthenticated segment outside `auth/`, you must keep it outside `(dashboard)` or guard it yourself.

---

## File Conventions

- **Names:** `page.tsx` `layout.tsx` `loading.tsx` `error.tsx` `not-found.tsx` use lowercase with hyphens only inside the segment folder name, never `Loading.tsx` or `NOT-FOUND.tsx` per `context7` `Next.js 16 App Router file conventions`.
- **`loading.tsx` scope:** Put a `loading.tsx` inside the segment that fetches. The file at `app/(dashboard)/loading.tsx:1` covers the whole dashboard, but `app/(dashboard)/projects/[id]/loading.tsx:1` narrows to the project dispatcher. Do not add a single root loader for everything, it makes every navigation show a full-page spinner per `exa` `meteoraweb` `samioda`.
- **`error.tsx` boundary:** Place `error.tsx` as a client component in the segment you want to isolate. It catches render errors in that subtree only. Do not put a single `error.tsx` at `app/` and expect it to isolate feature failures per `context7` `global-error` docs.
- **`not-found.tsx` vs `global-error.tsx`:** Use `not-found.tsx` with `notFound()` for missing content that should return 404, use `error.tsx` with `throw` for unexpected failures, keep `global-error.tsx:1` minimal with inline `html` `body` because it replaces the root layout when `app/layout.tsx:1` crashes per `exa` `samioda` table.
- **`use client`:** Use only when hooks, browser APIs, or shadcn interactivity need it. Keep `page.tsx` `layout.tsx` and `redirect("/projects")` as server components when possible per `context7` `App Router best practices 2026`.
- **Imports:** `import type` for type-only, `@/` absolute otherwise.

---

## Add a New Route Checklist

1. Create `app/(dashboard)/<segment>/page.tsx`. Pick server or client based on whether you need hooks. Verify parent guard coverage, `ProtectedRoute` already covers dashboard, `AdminRoute` covers admin only.
2. Add `app/(dashboard)/<segment>/loading.tsx` that returns a skeleton from `components/ui/page-loading.tsx:1` with dimensions matching the final page to avoid layout shift per `exa` `meteoraweb` loading pattern.
3. Add `app/(dashboard)/<segment>/error.tsx` as client with `ErrorStateCard` and `backHref` scoped to the segment. Test by throwing in `page.tsx`.
4. Add `app/(dashboard)/<segment>/not-found.tsx` when `page.tsx` may call `notFound()` for missing `project` or `kbData` entry. Use per-segment messaging per `nextjs.org not-found` file docs.
5. Register in docs with a row in `app/README.md:1` route table and update the guard matrix when the segment needs `AdminRoute` or `ProjectAccessRoute`.
6. Run `pnpm lint` `npx tsc --noEmit` and `pnpm build` when you touched layouts, because `app/layout.tsx:1` affects every route.

---

## Boundaries

- **Grouping:** Do not duplicate the same URL across two route groups like `(dashboard)/about` and `(marketing)/about`. They would conflict per `exa` `Next.js App Router route groups keep your folder structure sane`.
- **Auth separation:** Keep unauthenticated routes inside `auth/`. Do not move login forms into `(dashboard)` and then try to hide the sidebar with conditionals.
- **API separation:** Keep API contracts inside `app/api/` with typed `Request` and `NextResponse`. Do not add feature business logic inside `route.ts`, call `lib/ai/` or `lib/firebase/` helpers instead.
- **Placeholder dead folder:** `app/help/` at top level carries empty placeholders. It has no routes today, keep help under `app/(dashboard)/help/` and do not route from the top-level folder.
- **Styling:** Global styles live in `app/globals.css:1` Tailwind v4 plus `tw-animate-css` `oklch` `dark variant`. Do not add per-page globals.

---

## When to Read What

| Task | Read first |
|------|-----------|
| New authenticated page | `README.md` in this folder route table + `app/(dashboard)/layout.tsx:1` shell |
| New admin page | `app/(dashboard)/admin/layout.tsx:1` `components/auth/admin-route.tsx:1` |
| New project branch | `app/(dashboard)/projects/[id]/page.tsx:41` dispatcher + `features/README.md:1` registry |
| Gateway or node route | `[gatewayId]/page.tsx:1` `[nodeId]/page.tsx:1` plus `features/tray-watcher/README.md:1` |
| Help article | `app/(dashboard)/help/articles/[slug]/page.tsx:1` `kbData` + role gate `requiredRole` |
| Auth flow | `app/auth/login/page.tsx:1` `register` `forgot-password` plus `components/auth/protected-route.tsx:1` |
| API route | `app/api/chat/route.ts:1` provider and model checks + `lib/ai/providers.ts:1` |
| Loading or error or 404 | `app/(dashboard)/loading.tsx:1` `error.tsx:1` `not-found.tsx:1` plus `app/global-error.tsx:1` for shell |
| Theme or font or port | `app/layout.tsx:1` `app/globals.css:1` plus `README.md:1` at root for ports `3113` `3114` `https://upapdn.homes` |

---

## Common Pitfalls

- **DO NOT add `loading.tsx` at `app/` and expect per-segment spinners.** Scope loading to the segment that streams per `exa` `samioda` segment-level loading pattern.
- **DO NOT put `error.tsx` at the root and expect isolated failures.** A throw in `help` should not blank `projects` per `exa` blast radius control.
- **DO NOT call `notFound()` and then throw in the same branch.** Use `notFound()` for missing resources and `throw` for unexpected failures per `context7` `error vs not-found` guide.
- **DO NOT keep a dynamic `from` redirect without validation.** Login validates `?from` with `^/(?!/)` to avoid open redirect per `app/auth/login/page.tsx:21`.
- **DO NOT bypass `ProtectedRoute` by moving a dashboard page outside `(dashboard)`.** A page outside the group loses the guard silently.
- **DO NOT add a second root layout with the same path.** That would need `global-not-found.tsx` outside the normal layout per `nextjs.org global-not-found` docs.

---

## Working Agreement

- **Always:** Scope `loading.tsx` and `error.tsx` inside the segment you protect, keep `global-error.tsx:1` minimal with inline styles and `captureException`, keep `(dashboard)` as the single authenticated group.
- **Ask first:** Change `app/layout.tsx:1` `ThemeProvider` storage key or default theme, change `ProtectedRoute` redirect, add `global-not-found.tsx` outside normal layout, move `app/auth/` into `(dashboard)`, change `app/(dashboard)/projects/[id]/page.tsx:41` dispatcher 11 branches.
- **Never:** Edit `firmware/` from `app/`, commit without `pnpm lint` and `npx tsc --noEmit` after TypeScript changes, or create top-level `app/help/` routes that duplicate `(dashboard)/help`.
