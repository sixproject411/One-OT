## OVERVIEW
Shadcn UI component library with 33 shared React components built on Radix UI primitives.

## STRUCTURE
```
components/ui/
├── Form & Input (8): form.tsx, input.tsx, label.tsx, textarea.tsx, checkbox.tsx, radio-group.tsx, select.tsx, switch.tsx
├── Navigation (5): button.tsx, tabs.tsx, pagination.tsx, sidebar.tsx, separator.tsx  
├── Display (6): card.tsx, alert.tsx, badge.tsx, avatar.tsx, skeleton.tsx, loading-skeleton.tsx
├── Overlay (5): dialog.tsx, sheet.tsx, popover.tsx, tooltip.tsx, alert-dialog.tsx
├── Data (4): table.tsx, chart.tsx, calendar.tsx, accordion.tsx
├── Advanced (5): command.tsx, dropdown-menu.tsx, scroll-area.tsx, sonner.tsx, password-input.tsx
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Form patterns | components/ui/form.tsx | React Hook Form integration with Radix |
| Button variants | components/ui/button.tsx | CVA-based variants system |
| Card layouts | components/ui/card.tsx | Grid-based container system |
| Input styling | components/ui/input.tsx | Focus states + file input handling |
| Navigation patterns | components/ui/tabs.tsx, sidebar.tsx | Complex routing integration |

## CONVENTIONS
- **Function declarations**: PascalCase, no default exports
- **Props spreading**: `React.ComponentProps<"element">` for native HTML props
- **Class merging**: Use `cn()` utility for conditional classes
- **Data attributes**: `data-slot` pattern for component identification
- **Variant systems**: CVA (class-variance-authority) for component variants
- **Composition**: Compound components with shared contexts
- **Radix primitives**: Always use Radix UI for accessibility
- **Forward refs**: Slot composition for flexible asChild patterns

## ANTI-PATTERNS (THIS PROJECT)
- **NEVER** style Radix components directly - use className prop
- **NEVER** override data-slot attributes - reserved for system use
- **NEVER** use default exports - always named exports
- **NEVER** hardcode dimensions - use variant system
- **NEVER** skip focus states - all interactive elements need visible focus
- **NEVER** use inline styles - prefer Tailwind + cn() utility