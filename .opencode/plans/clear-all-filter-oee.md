# Add "Clear All Filter" Button to OEE Processing Tab

## Goal
Add a "Clear All Filter" button that resets all 21 column filters and the metric Selisih filter at once.

## Changes to `oee-processing-tab.tsx`

### 1. Add handler function (after `handleResetDone`)
```typescript
function handleClearAllFilters() {
  setColumnFilters(createEmptyColumnFilters())
  setMismatchMetricFilter(new Set())
}
```

### 2. Add hasActiveFilters computed value (for conditional disable)
```typescript
const hasActiveFilters = useMemo(
  () => ALL_COLUMN_FILTER_KEYS.some((key) => columnFilters[key].size > 0) || mismatchMetricFilter.size > 0,
  [columnFilters, mismatchMetricFilter],
)
```

### 3. Add button in the export action row (before Export CSV)
```tsx
<Button
  type="button"
  variant="outline"
  size="sm"
  onClick={handleClearAllFilters}
  disabled={!hasActiveFilters}
  className="h-8 w-full justify-center gap-1.5 sm:w-auto"
>
  <X className="h-3.5 w-3.5" />
  <span className="text-xs">Clear All Filter</span>
</Button>
```

### 4. Add X import to lucide-react (already imported at line 6)
The `X` icon is already imported from lucide-react.

## Location
- Button goes in the flex row at ~line 1358, before the Export CSV button
- Handler goes after `handleResetDone()` at ~line 877
- `hasActiveFilters` memo goes right after the handler

## Result
Button order: Clear All Filter → Export CSV → Export Excel → Reset Done
