# COMPONENTS/ADMIN

**Generated:** 2026-01-30
**Commit:** N/A
**Branch:** N/A

## OVERVIEW
19 specialized admin components for user, project, and system management workflows.

## STRUCTURE
```
components/admin/
├── tables/                   # Data tables with filtering/pagination
│   ├── users-table.tsx       # User management with export
│   ├── positions-table.tsx   # Position hierarchy table
│   └── project-status-table.tsx
├── dialogs/                  # Modal forms and confirmations
│   ├── *-dialog.tsx         # CRUD dialogs (project, user, position)
│   ├── *-confirm-dialog.tsx # Deletion confirmations
│   └── seed-*-dialog.tsx    # Data seeding workflows
├── pickers/                  # UI selection components
│   ├── icon-picker.tsx      # Icon selection with categories
│   ├── accent-color-picker.tsx # Theme color picker
│   └── advanced-seed-dropdown.tsx
└── states/                   # Empty/loading states
    ├── seed-empty-state.tsx
    └── reseed-dialog.tsx
```

## WHERE TO LOOK
| Task | Component | Key Features |
|------|----------|--------------|
| User management | users-table.tsx | Search, filters, export, pagination |
| Project CRUD | project-dialog.tsx | Form validation, icon/color pickers |
| Data deletion | delete-confirm-dialog.tsx | Async confirmation with loading |
| UI selection | icon-picker.tsx | Categorized icon grid with search |

## CONVENTIONS
- **Dialog Pattern**: All dialogs follow `{entity}-dialog.tsx` with controlled open state
- **Form Handling**: react-hook-form + zod validation for all forms
- **Table Pattern**: Search + filters + pagination + Excel export
- **Confirmation Dialogs**: Standardized delete workflows with loading states
- **Picker Components**: Searchable grids with visual feedback
- **Props Interface**: Suffix with `Props`, controlled components only
- **Client Components**: 'use client' at top for all admin components
- **Styling**: Tailwind utilities, responsive grids, consistent spacing
- **Error Handling**: toast notifications for all async operations