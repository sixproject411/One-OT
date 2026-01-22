# AGENTS.md - Development Guidelines for OT-UPA-Insight

This is a Next.js 16 App Router project with TypeScript, React 19, Shadcn UI, Tailwind CSS v4, and Firebase.

## 1. Environment & Commands

### Package Manager
- **MUST use `pnpm`**. Do not use `npm` or `yarn`.
- Install dependencies: `pnpm install`
- Add packages: `pnpm add <package>` (or `pnpm add -D <package>` for dev)

### Build & Verification
Since there is no dedicated test runner (Jest/Vitest) currently configured, "testing" implies running linting and type checking.

- **Development Server:** `pnpm dev` (Runs on port 3113)
- **Production Build:** `pnpm build` (Checks for type errors and build issues)
- **Start Production:** `pnpm start` (Runs on port 3114)
- **Linting:** `pnpm lint` (Runs ESLint)
- **Type Checking:** `npx tsc --noEmit` (Crucial for verifying TypeScript correctness)

**Agent Note:** Before marking a task as complete, ALWAYS run `pnpm lint && npx tsc --noEmit` to ensure no regressions.

### Testing
- **Current Status:** No unit test framework is set up.
- **Verification:** Manually verify changes via the UI or by writing temporary scripts in `scripts/`.
- **If adding tests:** Recommend installing Vitest (`pnpm add -D vitest @vitejs/plugin-react jsdom @testing-library/react`).

## 2. Code Style & Conventions

### TypeScript
- **Strict Mode:** Enabled. Do not use `any`; use `unknown` if necessary or refine types.
- **Interfaces vs Types:**
  - Use `interface` for public API definitions, component props, and object shapes.
  - Use `type` for unions, intersections, and primitives.
- **Props:** Suffix component props with `Props` (e.g., `UserCardProps`).
- **Enums:** Avoid TypeScript enums. Use `as const` objects for better tree-shaking and safety.

### React Components
- **Declaration:** Use `function ComponentName() {}` syntax. Do not use arrow functions for top-level components.
- **Client vs Server:**
  - By default, components are Server Components.
  - Add `'use client'` at the very top only when using hooks (`useState`, `useEffect`) or browser-only APIs.
- **Exports:** Use named exports (`export { Component }`) or `export function Component`. Avoid default exports for utility files.
- **Hooks:** Structure components as:
  1. Hooks (`useForm`, `useState`)
  2. Derived state / Memos
  3. Handlers (`onSubmit`, `handleClick`)
  4. Render (JSX)

### Tailwind CSS & UI
- **Version:** Tailwind CSS v4.
- **Styling:** Use utility classes. Avoid arbitrary values (`w-[123px]`) where possible; use theme tokens.
- **Conditional Classes:** ALWAYS use the `cn()` utility from `@/lib/utils` for merging classes.
  ```tsx
  <div className={cn("bg-red-500", isActive && "bg-blue-500", className)} />
  ```
- **Animations:** Use `tw-animate-css` or standard Tailwind animation utilities.

### Imports
Group imports in the following order:
1. React / Next.js core (`react`, `next/*`)
2. External libraries (`date-fns`, `zod`, etc.)
3. UI Components (`@/components/ui/*`)
4. Feature Components (`@/components/features/*`)
5. Utils / Hooks / Lib (`@/lib/*`, `@/hooks/*`)
6. Types (`@/types/*`)

```typescript
import { useState } from "react"
import { usePathname } from "next/navigation"
import { format } from "date-fns"

import { Button } from "@/components/ui/button"
import { ProjectCard } from "@/components/projects/project-card"
import { cn } from "@/lib/utils"
```

### File Structure
- **App Router:** Follow Next.js 13+ conventions (`layout.tsx`, `page.tsx`, `loading.tsx`).
- **Components:**
  - `components/ui`: Generic, reusable UI primitives (Shadcn).
  - `components/<feature>`: Domain-specific components.
- **Lib:**
  - `lib/firebase.ts`: Firebase initialization.
  - `lib/utils.ts`: Helper functions.

## 3. Error Handling
- **Defensive Programming:** Use specific error types where possible.
- **UI Feedback:** Use `sonner` for toast notifications on error.
- **Server Actions:** Return strict objects `{ success: boolean, error?: string, data?: T }` rather than throwing errors to the client boundary unless critical.

## 4. Naming Conventions
- **Files:** `kebab-case.tsx` (e.g., `user-profile.tsx`).
- **Components:** `PascalCase` (e.g., `UserProfile`).
- **Functions/Variables:** `camelCase` (e.g., `fetchUserData`).
- **Constants:** `UPPER_SNAKE_CASE` (e.g., `MAX_RETRY_COUNT`).
- **Booleans:** Prefix with `is`, `has`, `should` (e.g., `isLoading`, `hasError`).

## 5. Specific Rules & Patterns

### Forms
- Use `react-hook-form` + `zod` for all complex forms.
- Define schemas separate from the component if they are large.
- Use `Form`, `FormControl`, `FormField`, `FormItem`, `FormLabel`, `FormMessage` from `@/components/ui/form`.

### Firebase
- Initialize only once in `lib/firebase.ts`.
- Ensure strict separation of client-side (Auth, Firestore Client) and server-side (Admin SDK, if used) logic.
- **Security:** NEVER commit `.env` files or hardcode API keys.

### Critical Rules
- **ALWAYS use pnpm** - never npm or yarn
- Keep `use client` directives at the top of files
- Validate input with Zod schemas
- Never commit `.env` files or secrets
- Use Shadcn UI components over custom implementations
- Run `pnpm lint` before committing
