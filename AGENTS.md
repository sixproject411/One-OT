# PROJECT KNOWLEDGE BASE

**Generated:** 2026-03-02
**Project:** OT-UPA-Insight
**Stack:** Next.js 16, React 19, TypeScript, Shadcn UI, Tailwind CSS v4, Firebase

---

## COMMANDS

### Development & Production
```bash
pnpm dev         # Development server on port 3113
pnpm build       # Production build with full type checking
pnpm start       # Production server on port 3114
pnpm lint        # ESLint verification
npx tsc --noEmit # TypeScript type checking only
```

### Testing
This project does **not** have a test framework configured. Manual testing via browser or API clients is required.

### Database Migrations
```bash
pnpm migrate:projects  # Run project migration script
```

---

## DIRECTORY STRUCTURE

```
OT-UPA-Insight/
├── app/                    # Next.js 16 App Router with (dashboard) group
├── components/
│   ├── ui/                # 33 shared Shadcn components
│   ├── admin/             # 19 admin-specific components
│   ├── hardware/          # 11 hardware dashboard components
│   └── features/         # 5 domain-specific feature components
├── lib/
│   └── firebase/          # 18 modular Firebase integration files
├── types/                 # TypeScript definitions
├── hooks/                 # 8 custom React hooks
├── scripts/              # Database migration utilities
└── firmware/             # Arduino/embedded code (separate testing required)
```

---

## CODE STYLE GUIDELINES

### General Rules
- **Package Manager:** ALWAYS use pnpm (NEVER npm/yarn)
- **Strict Mode:** TypeScript strict mode is enabled - no `any` types allowed
- **No Suppression:** NEVER use `@ts-ignore` or `// @ts-ignore`

### Naming Conventions
- **Files:** kebab-case (e.g., `cooler-monitor.tsx`, `use-local-storage.ts`)
- **Components:** PascalCase (e.g., `Button`, `CoolerMonitor`)
- **Functions:** camelCase (e.g., `cn()`, `useLocalStorage()`)
- **Constants:** PascalCase with `as const` (NEVER use TypeScript enums)
- **Props Interfaces:** Suffix with `Props` (e.g., `ButtonProps`, `CoolerMonitorProps`)
- **Types:** Prefix with descriptive noun (e.g., `ProjectData`, `HardwareStatus`)

### Imports & Exports
- **Absolute Imports:** Use `@/` path alias (e.g., `import { cn } from "@/lib/utils"`)
- **Import Order:**
  1. External libraries (React, Radix, etc.)
  2. Internal absolute imports (@/...)
  3. Relative imports (./, ../)
- **Exports:** Named exports preferred; default exports only for page components

### Component Structure
```typescript
// 1. 'use client' at top if hooks/browser APIs used
'use client'

// 2. Imports
import * as React from "react"
import { SomeComponent } from "@some-lib"
import { cn } from "@/lib/utils"
import type { SomeProps } from "@/types"

// 3. Props interface (if complex)
interface ButtonProps extends React.ComponentProps<"button"> {
  variant?: "default" | "outline"
  // ...
}

// 4. Main component with ForwardRef when interactive
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn("base-classes", variantClasses[variant], className)}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

// 5. Named exports
export { Button, buttonVariants }
```

### Styling Guidelines
- **Tailwind v4:** Use utility classes directly
- **Conditional Classes:** ALWAYS use `cn()` from `@/lib/utils` (never raw template literals)
- **Variants:** Use CVA (class-variance-authority) for component variants
- **Colors:** Use CSS custom properties (e.g., `bg-primary`, `text-destructive`)
- **Spacing:** Use Tailwind scale (m-4, p-2, gap-3, etc.)

### TypeScript Rules
- **Prefer `interface`** over `type` for object shapes
- **Explicit Return Types:** Add return types for complex functions
- **Null Handling:** Use optional chaining (`?.`) and nullish coalescing (`??`)
- **Generic Constraints:** Use `<T extends ...>` for reusable components
- **Avoid `any`:** Use `unknown` if type is truly unknown, then narrow with type guards

### Error Handling
- **Try/Catch:** Wrap async operations in try/catch
- **Console Errors:** Use `console.error()` for logging (see `hooks/use-local-storage.ts:15-17`)
- **User Feedback:** Use toast notifications (sonner) for user-facing errors
- **Error Boundaries:** Use existing `error-boundary.tsx` for component-level error catching

### Accessibility
- Use Radix UI primitives (already accessible)
- Include `aria-*` attributes where needed
- Ensure keyboard navigation works
- Use semantic HTML elements

---

## KEY PATTERNS

### Firebase Separation
- **Client SDK:** `lib/firebase/client.ts` - for browser contexts
- **Server SDK:** `lib/firebase/admin.ts` - for server components/API routes
- NEVER import admin SDK in client components

### Hardware Components
- Naming: `{system}-{type}` (e.g., `cooler-monitor.tsx`)
- State: Complex components manage their own state (1000+ lines common)
- Data: Real-time subscriptions via Firebase

### Dashboard Routes
- Organized in `(dashboard)` route group
- Nested admin routes in `app/(dashboard)/admin/`

---

## ANTI-PATTERNS (NEVER DO)

| Anti-Pattern | Solution |
|--------------|----------|
| Using npm/yarn | Use pnpm exclusively |
| TypeScript enums | Use `as const` objects |
| Hardcoded API keys | Use environment variables |
| Default exports (utils) | Use named exports |
| `@ts-ignore` | Fix the type error properly |
| Raw template literals for classes | Always use `cn()` |
| Modifying firmware without testing | Test thoroughly first |

---

## WHERE TO LOOK

| Task | Location | Notes |
|------|----------|-------|
| Routing | app/(dashboard) | Complex nested admin routes |
| UI Components | components/ui | Shadcn-based, use cn() |
| Firebase | lib/firebase | Client/server separation |
| Hardware | components/hardware | Cooler/energy/tray systems |
| Admin | components/admin | Forms, tables, management |
| Hooks | hooks | Custom React patterns |
| Types | types | Strict TypeScript interfaces |

---

## NOTES

- Main entry redirects to `/projects`
- Firebase Admin SDK only in server contexts
- Hardware monitoring is core domain
- No test framework - manual testing required
