# Add "Select Matched/Mismatched" Toggle in E/R Pair Filter Popovers

## Goal
Tambahkan tombol toggle di filter popover untuk kolom E/R pair yang bisa cycling: Select Matched → Select Mismatched → Clear All.

## Behavior
- **Klik 1**: Pilih semua opsi di mana Entry == Report (misal `"480 / 480"`, `"0 / 0"`)
- **Klik 2**: Pilih semua opsi di mana Entry ≠ Report (misal `"480 / 300"`, `"10 / 15"`)
- **Klik 3**: Clear all (reset)
- Tombol hanya muncul di kolom E/R pair, bukan di kolom lain seperti date, line, status, dll.

## E/R Pair Columns (12 kolom)
- calendar, no-order, break-time, maintenance, trial
- schedule-loss, planned-dt, unplanned-dt, std-output
- good-kg, actual, item-distinct

## Changes to `oee-processing-tab.tsx`

### 1. Add type for match toggle state
```typescript
type MatchToggleState = "none" | "matched" | "mismatched"
```

### 2. Add state for match toggle per E/R pair column
```typescript
const [matchToggleState, setMatchToggleState] = useState<Record<string, MatchToggleState>>({})
```

### 3. Add helper to detect if a value string is matched
```typescript
function isMatchedValue(value: string): boolean {
  const parts = value.split(" / ")
  if (parts.length !== 2) return false
  return parts[0] === parts[1]
}
```

### 4. Add handler for toggle cycling
```typescript
function handleMatchToggle(columnKey: string, options: string[]) {
  const current = matchToggleState[columnKey] ?? "none"
  const next: MatchToggleState = current === "none" ? "matched" : current === "matched" ? "mismatched" : "none"

  let newFilter: Set<string>
  if (next === "matched") {
    newFilter = new Set(options.filter(isMatchedValue))
  } else if (next === "mismatched") {
    newFilter = new Set(options.filter((v) => !isMatchedValue(v)))
  } else {
    newFilter = new Set()
  }

  setMatchToggleState((prev) => ({ ...prev, [columnKey]: next }))
  onColumnFilterChange(columnKey, newFilter)
}
```

### 5. Update `FilterableHeaderCell` component
Add new props:
```typescript
interface FilterableHeaderCellProps {
  ...
  showMatchToggle?: boolean
  matchToggleState?: MatchToggleState
  onMatchToggle?: () => void
}
```

Add button in popover between Select All/Unselect All and the checkbox list:
```tsx
{showMatchToggle && onMatchToggle && (
  <Button
    variant="outline"
    size="sm"
    className={cn(
      "h-6 flex-1 px-1.5 text-[10px]",
      matchToggleState === "matched" && "border-primary text-primary",
      matchToggleState === "mismatched" && "border-destructive text-destructive",
    )}
    onClick={onMatchToggle}
  >
    {matchToggleState === "none" && "Select Matched"}
    {matchToggleState === "matched" && "Select Mismatched"}
    {matchToggleState === "mismatched" && "Clear Match Filter"}
  </Button>
</div>
```

### 6. Update header mapping in `OeeComparisonVirtualTable`
Pass match toggle props for E/R pair columns:
```typescript
const E_R_PAIR_COLUMNS = new Set<ColumnFilterKey>([
  "calendar", "no-order", "break-time", "maintenance", "trial",
  "schedule-loss", "planned-dt", "unplanned-dt", "std-output",
  "good-kg", "actual", "item-distinct",
])

// In the column mapping:
<FilterableHeaderCell
  ...
  showMatchToggle={E_R_PAIR_COLUMNS.has(columnKey)}
  matchToggleState={matchToggleState[column.key]}
  onMatchToggle={() => handleMatchToggle(column.key, filterOptions)}
/>
```

### 7. Pass matchToggleState from parent component
Update `OeeComparisonVirtualTableProps` to include:
```typescript
matchToggleState: Record<string, MatchToggleState>
onMatchToggle: (columnKey: string, options: string[]) => void
```

## Files Modified
1. `features/production-flow/ui/components/oee-processing-tab.tsx` — state, handler, props

## Verification
- Lint: `pnpm eslint features/production-flow/ui/components/oee-processing-tab.tsx`
- Typecheck: `npx tsc --noEmit`
- Manual: Open filter on Calendar column → click "Select Matched" → only "480 / 480" etc selected → click again → only mismatched selected → click again → clear
