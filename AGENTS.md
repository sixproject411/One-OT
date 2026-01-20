# AGENTS.md - Development Guidelines for OT-UPA-Insight

This is a Next.js 16 App Router project with TypeScript, React 19, Shadcn UI, Tailwind CSS v4, and Firebase.

## Build, Lint, and Test Commands

```bash
# Development server (port 3113)
pnpm dev

# Production build
pnpm build

# Start production server (port 3114)
pnpm start

# Run ESLint
pnpm lint

# Install dependencies (ALWAYS use pnpm, never npm/yarn)
pnpm install

# Add new package
pnpm add package-name

# Add dev dependency
pnpm add -D package-name

# Remove package
pnpm remove package-name

# Install Shadcn UI component
pnpm dlx shadcn@latest add button card dialog form input

# Type-check TypeScript (included in build, can run separately)
npx tsc --noEmit
```

**Note:** This project does not currently have test files or a test runner configured.

## Code Style Guidelines

### TypeScript
- Use TypeScript for ALL code with strict mode enabled
- Prefer `interface` over `type` for object shapes
- Avoid `any` - use `unknown` or proper types
- Use type inference when possible
- Avoid enums - use `as const` objects instead

```typescript
// Good
interface UserProfile { id: string; name: string }
type Status = "idle" | "loading" | "success"
const Status = { Idle: "idle", Loading: "loading" } as const

// Bad
type UserProfile = { id: string; name: string }
enum Status { Idle, Loading, Success }
```

### Naming Conventions
- `camelCase` for variables, functions, and constants
- `PascalCase` for React components, interfaces, and types
- `kebab-case` for files and folders
- Use descriptive boolean names with auxiliary verbs: `isLoading`, `hasPermission`, `canSubmit`
- Suffix component props with `Props`: `UserCardProps`

### Imports Organization
Order imports into groups separated by blank lines:
1. React and Next.js imports
2. Third-party libraries
3. UI components (`@/components/ui/*`)
4. Local components
5. Utils and helpers (`@/lib/*`)
6. Types

```typescript
import { useState } from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { UserCard } from "@/components/user-card"
import { cn } from "@/lib/utils"
import type { User } from "@/types/user"
```

### React Components
- Use function declarations (`function MyComponent()`), not arrow functions
- Server Components are default in App Router - minimize `use client`
- Component structure order: props interface → component function → hooks → handlers → derived state → render → JSX
- Use the `cn()` utility for conditional Tailwind classes
- Use `sonner` for toast notifications

```typescript
import { toast } from "sonner"

interface ButtonProps {
  variant?: "default" | "outline" | "ghost"
  className?: string
}

export function Button({ variant = "default", className }: ButtonProps) {
  return <button className={cn("base-class", variant && variant, className)} />
}
```

### Tailwind CSS
- Use Tailwind v4 with `@tailwindcss/postcss`
- Use `cn()` utility for conditional classes
- Avoid hardcoded colors - use design tokens
- Use `tw-animate-css` for animations

### Forms and Validation
- Use `react-hook-form` with `zod` resolvers
- Create Zod schemas for form validation
- Use Shadcn Form components with `FormField`, `FormItem`, `FormLabel`, etc.

```typescript
import { z } from "zod"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
})

type LoginFormData = z.infer<typeof loginSchema>

export function LoginForm() {
  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  function onSubmit(data: LoginFormData) {
    console.log(data)
  }

  return <form onSubmit={form.handleSubmit(onSubmit)}>{/* ... */}</form>
}
```

### Firebase
- Initialize Firebase apps in `lib/firebase.ts`
- Use Firebase services (Auth, Firestore, etc.) in server-safe contexts
- Keep Firebase client-side code in Client Components
- Never expose Firebase service account keys

### Error Handling
- Handle errors explicitly with specific error types
- Never expose sensitive information in error messages
- Log errors internally, return generic messages to users
- Use `try/catch` with proper error typing

```typescript
try {
  await riskyOperation()
} catch (error) {
  if (error instanceof ValidationError) { /* handle */ }
  console.error("Operation failed:", error)
  toast.error("An error occurred")
  throw new Error("An error occurred")
}
```

### File Structure
```
app/
  ├── layout.tsx         # Root layout
  ├── page.tsx           # Home page
  ├── loading.tsx        # Loading UI
  ├── error.tsx          # Error UI
  └── [slug]/            # Dynamic routes
lib/
  ├── utils.ts           # Utility functions (cn, etc.)
  └── firebase.ts        # Firebase initialization
components/
  ├── ui/                # Shadcn UI components
  └── [feature]/         # Feature-specific components
types/                   # TypeScript type definitions
```

### Critical Rules
- **ALWAYS use pnpm** - never npm or yarn
- Keep `use client` directives at the top of files
- Validate input with Zod schemas
- Never commit `.env` files or secrets
- Use Shadcn UI components over custom implementations
- Run `pnpm lint` before committing
