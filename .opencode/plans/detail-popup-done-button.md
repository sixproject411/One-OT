# Add Done Button in Detail Popup Header

## Goal
Tambahkan tombol Done di header detail popup, posisi sebelum tombol navigasi (Prev/Next). Saat diklik: toggle done status → tutup popup.

## Behavior
- Tombol Done di kiri navControls (sebelum Prev button)
- Jika sudah done: tampil dengan primary color + checkmark icon
- Jika belum done: tampil dengan outline variant + checkbox icon
- Saat diklik: toggle done → tutup popup (onOpenChange(false))

## Changes to `oee-processing-tab.tsx`

### 1. Add `onToggleDoneAndClose` handler
```typescript
function handleToggleDoneAndClose(rowKey: string) {
  const isDone = doneKeys.has(rowKey)
  // Toggle locally immediately
  setDoneKeys((prev) => {
    const next = new Set(prev)
    if (!isDone) next.add(rowKey)
    else next.delete(rowKey)
    return next
  })
  // Persist to Firestore
  toggleOeeComparisonDoneKey(projectId, reportMonthKey, rowKey, !isDone).then((result) => {
    if (result.error) {
      // Rollback on error
      setDoneKeys((prev) => {
        const next = new Set(prev)
        if (isDone) next.add(rowKey)
        else next.delete(rowKey)
        return next
      })
      toast.error(result.error)
    } else {
      toast.success(isDone ? "Status done dihapus" : "Row ditandai done")
    }
  })
  // Close popup
  setSelectedDetailRowKey(null)
  setDetailNavigation(null)
}
```

### 2. Pass new prop to `OeeComparisonDetailView`
```tsx
<OeeComparisonDetailView
  ...
  isRowDone={selectedDetailRowKey ? doneKeys.has(selectedDetailRowKey) : false}
  onToggleDoneAndClose={() => selectedDetailRowKey && handleToggleDoneAndClose(selectedDetailRowKey)}
/>
```

## Changes to `oee-comparison-detail-view.tsx`

### 1. Update interface
```typescript
interface OeeComparisonDetailViewProps {
  ...
  isRowDone: boolean
  onToggleDoneAndClose: () => void
}
```

### 2. Add Check/CheckSquare icons import
```typescript
import { Check, CheckSquare, ChevronLeft, ChevronRight, Info, X } from "lucide-react"
```

### 3. Add Done button to navControls (before Prev button)
```tsx
const navControls = (
  <div className="flex items-center gap-1.5 shrink-0">
    <Button
      variant={isRowDone ? "default" : "outline"}
      size="sm"
      onClick={onToggleDoneAndClose}
      className={cn("h-8 gap-1 px-2 text-xs", isRowDone && "bg-primary text-primary-foreground")}
    >
      {isRowDone ? <Check className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
      Done
    </Button>
    <Separator orientation="vertical" className="h-6" />
    <Button variant="outline" size="sm" onClick={onNavigatePrev} disabled={!canNavigatePrev} className="h-8 w-8 p-0">
      <ChevronLeft className="h-4 w-4" />
    </Button>
    {navigationLabel && (
      <span className="text-xs text-muted-foreground px-1 tabular-nums min-w-[48px] text-center">
        {navigationLabel}
      </span>
    )}
    <Button variant="outline" size="sm" onClick={onNavigateNext} disabled={!canNavigateNext} className="h-8 w-8 p-0">
      <ChevronRight className="h-4 w-4" />
    </Button>
    <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} className="h-8 w-8 p-0">
      <X className="h-4 w-4" />
    </Button>
  </div>
)
```

### 4. Add Separator import
```typescript
import { Separator } from "@/components/ui/separator"
```

## Files Modified
1. `features/production-flow/ui/components/oee-processing-tab.tsx` — handler + props
2. `features/production-flow/ui/components/oee-comparison-detail-view.tsx` — Done button UI

## Verification
- Lint: `pnpm eslint features/production-flow/ui/components/oee-processing-tab.tsx features/production-flow/ui/components/oee-comparison-detail-view.tsx`
- Typecheck: `npx tsc --noEmit`
- Manual: Buka detail → klik Done → popup tutup, toast muncul, checkbox di tabel tercentang
