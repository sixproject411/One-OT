# app/(dashboard) AGENTS.md

**Generated:** 2026-01-30
**Reason:** High complexity nested routing with sophisticated middleware
**Score:** 18
**Branch:** N/A

## OVERVIEW
Next.js 16 App Router with protected dashboard group and role-based routing.

## STRUCTURE
```
app/(dashboard)/                 # Route group with shared layout
├── layout.tsx                  # Root: SidebarLayout > DashboardLayout
├── admin/                      # Admin-only nested routes
│   ├── layout.tsx             # AdminRoute guard with Shield UI
│   ├── projects/page.tsx      # Project management
│   └── users/page.tsx         # User management
├── help/                       # Help system with articles
│   ├── articles/[slug]/page.tsx
│   └── articles/layout.tsx    # Passthrough layout
├── projects/                   # Dynamic project hub
│   ├── page.tsx               # Projects overview
│   └── [id]/page.tsx          # Project-specific dashboards
├── activity/page.tsx          # Activity logs
├── about/page.tsx             # About section
└── profile/page.tsx           # User profile
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Route protection | components/auth/ | AdminRoute, ProjectAccessRoute guards |
| Dynamic routing | projects/[id]/page.tsx | Project-type conditional rendering |
| Nested layouts | admin/layout.tsx | Protected admin area with Shield UI |
| Layout composition | layout.tsx | SidebarLayout > DashboardLayout chain |

## CONVENTIONS
- **Route groups**: Use parentheses for shared layouts without affecting URL
- **Middleware**: Component-based route guards (AdminRoute, ProjectAccessRoute)
- **Dynamic rendering**: Project ID determines dashboard component selection
- **Protection layers**: Auth → Role → Project access hierarchy
- **Layout patterns**: Nested layouts compose but don't create path segments
- **Error handling**: notFound() for missing projects, toast notifications for access denied