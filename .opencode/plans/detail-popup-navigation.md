# Add Previous/Next Navigation in OEE Detail Popup

## Goal
Tambahkan tombol navigasi Previous/Next di header detail popup untuk berpindah antar baris comparison dengan **Line yang sama**, melintasi Shift dan Tanggal.

## Behavior
- **Scope**: Navigasi melewati SEMUA baris comparison (bukan hanya filtered rows) untuk Line yang sama
- **Wrap**: Stop di ujung — tombol Previous disabled di baris pertama, Next disabled di baris terakhir
- **Posisi**: Di header dialog, sejajar dengan judul "Detail LINE19 - Shift 2"
- **Icon**: ChevronLeft / ChevronRight dari lucide-react

## Changes to `oee-processing-tab.tsx`

### 1. Add navigation state
```typescript
const [navigationContext, setNavigationContext] = useState<{
  allRowsForLine: OeeComparisonTableRow[]
  currentIndex: number
} | null>(null)
```

### 2. Update `handleOpenDetail` to build navigation context
```typescript
function handleOpenDetail(rowKey: string) {
  setSelectedDetailRowKey(rowKey)
  // Build navigation context
  const clickedRow = comparisonRows.find(r => r.key === rowKey)
  if (clickedRow) {
    const sameLineRows = comparisonRows
      .filter(r => r.lineNumber === clickedRow.lineNumber)
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey)
        return a.shiftNumber - b.shiftNumber
      })
    const idx = sameLineRows.findIndex(r => r.key === rowKey)
    setNavigationContext({ allRowsForLine: sameLineRows, currentIndex: idx })
  }
}
```

### 3. Add navigation handler
```typescript
function handleNavigateDetail(direction: "prev" | "next") {
  if (!navigationContext) return
  const newIndex = navigationContext.currentIndex + (direction === "prev" ? -1 : 1)
  if (newIndex < 0 || newIndex >= navigationContext.allRowsForLine.length) return
  const newRow = navigationContext.allRowsForLine[newIndex]
  setSelectedDetailRowKey(newRow.key)
  setNavigationContext(prev => prev ? { ...prev, currentIndex: newIndex } : null)
}
```

### 4. Pass navigation props to `OeeComparisonDetailView`
```tsx
<OeeComparisonDetailView
  row={selectedDetailRow}
  open={Boolean(selectedDetailRow)}
  onOpenChange={handleDetailOpenChange}
  canNavigatePrev={navigationContext ? navigationContext.currentIndex > 0 : false}
  canNavigateNext={navigationContext ? navigationContext.currentIndex < navigationContext.allRowsForLine.length - 1 : false}
  onNavigatePrev={() => handleNavigateDetail("prev")}
  onNavigateNext={() => handleNavigateDetail("next")}
/>
```

## Changes to `oee-comparison-detail-view.tsx`

### 1. Update interface
```typescript
interface OeeComparisonDetailViewProps {
  row: OeeComparisonRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  canNavigatePrev: boolean
  canNavigateNext: boolean
  onNavigatePrev: () => void
  onNavigateNext: () => void
}
```

### 2. Update DialogHeader (desktop) with navigation buttons
```tsx
<DialogHeader className="flex-row items-center justify-between gap-2">
  <div className="min-w-0 flex-1">
    <DialogTitle>{title}</DialogTitle>
    <DialogDescription>{description}</DialogDescription>
  </div>
  <div className="flex items-center gap-1 shrink-0">
    <Button
      variant="outline"
      size="sm"
      onClick={onNavigatePrev}
      disabled={!canNavigatePrev}
      className="h-8 w-8 p-0"
    >
      <ChevronLeft className="h-4 w-4" />
    </Button>
    <span className="text-xs text-muted-foreground px-1">
      {navigationContext?.currentIndex + 1} / {navigationContext?.allRowsForLine.length}
    </span>
    <Button
      variant="outline"
      size="sm"
      onClick={onNavigateNext}
      disabled={!canNavigateNext}
      className="h-8 w-8 p-0"
    >
      <ChevronRight className="h-4 w-4" />
    </Button>
  </div>
</DialogHeader>
```

### 3. Update SheetHeader (mobile) similarly
```tsx
<SheetHeader>
  <div className="flex items-center justify-between gap-2">
    <div className="min-w-0 flex-1">
      <SheetTitle>{title}</SheetTitle>
      <SheetDescription>{description}</SheetDescription>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      <Button variant="outline" size="sm" onClick={onNavigatePrev} disabled={!canNavigatePrev} className="h-8 w-8 p-0">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="text-xs text-muted-foreground px-1">
        {navigationContext?.currentIndex + 1} / {navigationContext?.allRowsForLine.length}
      </span>
      <Button variant="outline" size="sm" onClick={onNavigateNext} disabled={!canNavigateNext} className="h-8 w-8 p-0">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  </div>
</SheetHeader>
```

### 4. Add ChevronLeft, ChevronRight, Button imports
```typescript
import { ChevronLeft, ChevronRight, Info } from "lucide-react"
import { Button } from "@/components/ui/button"
```

## Files Modified
1. `features/production-flow/ui/components/oee-processing-tab.tsx` — navigation state + handlers
2. `features/production-flow/ui/components/oee-comparison-detail-view.tsx` — UI navigation buttons

## Verification
- Lint: `pnpm eslint features/production-flow/ui/components/oee-processing-tab.tsx features/production-flow/ui/components/oee-comparison-detail-view.tsx`
- Typecheck: `npx tsc --noEmit`
- Manual: Open detail popup → click Next/Previous → verify row changes, counter updates, buttons disabled at boundaries
