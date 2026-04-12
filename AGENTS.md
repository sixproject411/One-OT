# AGENTS.md

## Overview

- Project: `OT-UPA-Insight`
- Stack: Next.js 16 App Router, React 19, TypeScript strict mode, Tailwind CSS v4, Shadcn UI, Firebase
- Package manager: `pnpm` only
- Main app behavior: `/` redirects to `/projects`
- Primary domains: project dashboards, admin tooling, hardware monitoring, production-flow features

## Rule Files

- Root agent guide exists and should be kept current: `AGENTS.md`
- Additional local guides exist in subtrees and should be checked when editing there: `app/(dashboard)/AGENTS.md`, `components/admin/AGENTS.md`, `components/ui/AGENTS.md`, `lib/firebase/AGENTS.md`, `features/production-flow/AGENTS.md`, `firmware/AGENTS.md`, `scripts/python/AGENTS.md`
- No Cursor rules were found in `.cursor/rules/`
- No `.cursorrules` file was found
- No Copilot instructions were found in `.github/copilot-instructions.md`

## Install And Run

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

- Dev server: `pnpm dev` on port `3113`
- Production build: `pnpm build`
- Production server: `pnpm start` on port `3114`
- App landing route redirects from `/` to `/projects`

## Build, Lint, Typecheck, Test

```bash
# development
pnpm dev

# production
pnpm build
pnpm start

# lint whole repo
pnpm lint

# lint one file or folder
pnpm eslint app/page.tsx
pnpm eslint "components/ui/**/*.tsx"

# typecheck whole repo
npx tsc --noEmit

# run migration scripts
pnpm migrate:projects
pnpm migrate:production-flow-monthly
```

## Testing Reality

- There is currently no test runner configured in `package.json`
- No `*.test.*` or `*.spec.*` files were found in the application code
- There is no single-test command today because there are no automated tests set up
- For any task that would normally require tests, use this verification order:
  1. `pnpm lint`
  2. `npx tsc --noEmit`
  3. `pnpm build`
  4. Manual browser validation via `pnpm dev`
- If you add a test framework later, update this file with both full-suite and single-test commands immediately

## Key Paths

- `app/`: App Router routes, layouts, redirects
- `components/ui/`: shared Shadcn and Radix primitives
- `components/admin/`: admin panels, forms, management tables
- `features/production-flow/`: largest domain area; edit carefully
- `lib/firebase/`: auth, Firestore, Realtime Database helpers
- `hooks/`, `types/`, `lib/utils.ts`: shared hooks, types, utilities
- `firmware/`: embedded code and vendored libraries; higher-risk area

## Code Style

### Imports

- Prefer absolute imports with `@/` for app code
- Typical order: React/Next/third-party, then `@/...`, then relative imports
- Use `import type` for type-only imports when practical
- Keep imports grouped and stable; follow surrounding file conventions

### Formatting

- Match the existing file's style before imposing a new one
- Most app code uses double quotes and no semicolons
- Generated or config files may use semicolons; leave them consistent with the file
- Keep lines readable; extract helpers instead of building huge inline expressions when they become hard to scan
- Use ASCII unless the file already needs localized content or special symbols

### Naming

- Files: kebab-case like `cooler-monitor.tsx` and `use-local-storage.ts`
- Components: PascalCase
- Hooks: `useSomething`
- Functions and variables: camelCase
- Constants: `UPPER_SNAKE_CASE` for true constants, otherwise descriptive `camelCase`; many literal option arrays use `as const`
- Props interfaces: `SomethingProps`
- Avoid TypeScript `enum`; prefer unions or `as const` objects/arrays

### TypeScript

- `strict` mode is enabled; preserve strict typing
- Do not use `any`; use `unknown` plus narrowing when necessary
- Prefer `interface` for object-like props and shared shapes
- Use explicit return types for exported helpers and non-trivial functions
- Favor narrow literal types with `as const` where appropriate
- Use optional chaining and nullish coalescing for nullable paths
- Do not add `@ts-ignore`; fix the type issue properly

### React And Next.js

- Add `'use client'` only when hooks, browser APIs, or client-only libraries are needed
- Default export page components in `app/`; prefer named exports elsewhere
- Keep server/client boundaries clear
- Use `React.forwardRef` for reusable interactive primitives when the existing component pattern calls for it
- Preserve App Router conventions and colocated route files

### Styling

- Use Tailwind utility classes directly
- Use `cn()` from `@/lib/utils` for conditional class composition
- Use `cva` for reusable variant-heavy components where it already fits the local pattern
- Prefer design tokens and semantic classes such as `bg-primary`, `text-muted-foreground`, `border-border`
- Do not build class strings with raw template literals when `cn()` is clearer

### Firebase Boundaries

- Keep browser-safe Firebase code separate from admin/server code
- Never import Firebase admin code into client components
- Client-side Firebase config lives in `.env.local` via `NEXT_PUBLIC_FIREBASE_*`
- Never hardcode API keys, tokens, or Firebase credentials
- Check `lib/firebase/AGENTS.md` when editing Firebase integration points

### Error Handling

- Wrap async mutations and network work in `try/catch`
- Use `console.error(error)` for developer diagnostics when needed
- Use `toast.success(...)` and `toast.error(...)` from `sonner` for user-facing outcomes in client UI
- Fail with actionable messages; do not swallow errors silently

### Lint Expectations

- ESLint uses Next core-web-vitals plus TypeScript rules
- Unused variables are errors unless intentionally prefixed with `_`
- If a value is intentionally unused, rename it with a leading underscore instead of disabling the rule

### Accessibility

- Prefer Radix and Shadcn primitives for accessible interactions
- Preserve keyboard navigation, focus visibility, and semantic HTML
- Add `aria-*` attributes when state is not obvious from native semantics

## Working Agreement For Agents

- Check for a nearer `AGENTS.md` before editing files deep in a subtree
- Make the smallest reasonable change that fits existing patterns
- Do not introduce a new framework or major pattern for a local fix
- Run `pnpm lint` and `npx tsc --noEmit` after meaningful TypeScript changes
- Run `pnpm build` for changes that affect routes, config, or shared infrastructure
- Manual QA is required for UI-heavy changes because no automated tests exist
- Production-flow files can be very large; prefer targeted edits and helper extraction over broad rewrites
- This repo already contains subtree-specific guidance; root guidance should stay general and accurate
