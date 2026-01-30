# PROJECT KNOWLEDGE BASE

**Generated:** 2026-01-30
**Commit:** N/A
**Branch:** N/A

## OVERVIEW
Next.js 16 App Router project with React 19, TypeScript, Shadcn UI, Tailwind CSS v4, and Firebase for OT-UPA-Insight management system.

## STRUCTURE
```
otgroup-dev/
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
└── scripts/              # Database migration and utilities
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Routing structure | app/(dashboard) | Complex nested admin routes |
| UI components | components/ui | Shadcn-based, use cn() utility |
| Firebase config | lib/firebase | Modular client/server separation |
| Hardware dashboards | components/hardware | Cooler/energy/tray monitoring |
| Admin forms/tables | components/admin | Specialized admin UI patterns |
| Shared hooks | hooks | Custom React patterns |
| Type definitions | types | Strict TypeScript interfaces |

## CODE MAP
| Symbol | Type | Location | Role |
|--------|------|----------|------|
| cn | function | lib/utils.ts | Class name merging utility |
| Layout | component | app/layout.tsx | Root layout with auth |
| cooler-monitor | component | components/hardware/cooler-monitor.tsx | Main cooling dashboard |
| energy-monitoring | component | components/hardware/energy-monitoring.tsx | Power management interface |

## CONVENTIONS
- **Package manager:** ALWAYS use pnpm (NEVER npm/yarn)
- **Components:** Function declarations, PascalCase, kebab-case files
- **Props interface:** Suffix with `Props`
- **Client components:** Add 'use client' at top only for hooks/browser APIs
- **Styling:** Tailwind v4 utilities with cn() for conditional classes
- **TypeScript:** Strict mode enabled, no `any` types, prefer `interface` over `type`

## ANTI-PATTERNS (THIS PROJECT)
- **NEVER** use npm or yarn - pnpm required
- **NEVER** use TypeScript enums - use `as const` objects
- **NEVER** commit `.env` files or hardcode API keys
- **NEVER** use default exports for utility files
- **NEVER** suppress TypeScript errors with `@ts-ignore`
- **NEVER** modify Arduino firmware without proper testing

## UNIQUE STYLES
- Firebase strict client/server separation in lib/firebase
- Hardware component naming pattern: `{system}-{type}` (cooler-monitor)
- Dashboard route organization in (dashboard) group
- Complex components use hooks-first structure
- Database migrations via tsx scripts in scripts/

## COMMANDS
```bash
pnpm dev         # Development server (port 3113)
pnpm build       # Production build with type checking
pnpm lint        # ESLint verification
npx tsc --noEmit # TypeScript type checking
pnpm start       # Production server (port 3114)
```

## NOTES
- Main entry redirects to /projects
- Complex dashboard components (1000+ lines) handle their own state
- Firebase Admin SDK used only in server contexts
- Hardware monitoring is core domain (cooler, energy, tray systems)