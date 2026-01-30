# UI Components Knowledge Base

**Generated:** 2026-01-30

## OVERVIEW
33 shared Shadcn UI components built on Radix UI primitives.

## STRUCTURE
```
components/ui/
├── forms/             # Form building blocks
├── tables/            # Table components with sorting/filtering
├── feedback/          # Loading, error states, confirmations
├── overlays/          # Modals, sheets, tooltips
└── primitives/        # Basic interactive elements
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Form components | button.tsx, input.tsx, label.tsx | Use cn() + cva for variants |
| Complex forms | form.tsx, textarea.tsx, select.tsx | Controlled patterns |
| Data tables | table.tsx, data-table.tsx | Server-side integration |
| Loading/error | loading-spinner.tsx, error-boundary.tsx | Graceful degradation |
| Overlay patterns | dialog.tsx, sheet.tsx, popover.tsx | Radix primitives |

## CONVENTIONS
- **Styling:** Tailwind + cn() utility for class merging
- **Variants:** CVA (class-variance-authority) for component states
- **Props:** ForwardRef with proper TypeScript interfaces
- **Exports:** Default export for components, named for utilities
- **Structure:** ForwardRef wrapper + inner component + exports

## ANTI-PATTERNS
- **NEVER** bypass cn() - always use for conditional classes
- **NEVER** hardcode colors - use theme tokens via CSS variables
- **NEVER** omit forwardRef for focus management
- **NEVER** mix Radix with raw DOM elements

## UNIQUE STYLES
- Radix UI primitives for accessibility
- CVA-based variant system (hover/focus/disabled states)
- Consistent prop interfaces (size, variant, disabled)
- Built-in TypeScript严格 typing