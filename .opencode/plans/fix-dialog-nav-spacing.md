# Fix Dialog Navigation Button Spacing

## Problem
Tombol X bawaan DialogContent (absolute positioned `top-4 right-4`) terlalu mepet dengan tombol navigasi Next yang ada di header kanan.

## Solution
Sembunyikan tombol X bawaan DialogContent via `showCloseButton={false}`, lalu tambahkan tombol X manual di navControls kita sendiri agar spacing terkontrol.

## Changes to `oee-comparison-detail-view.tsx`

### 1. Add X import (if not already)
```typescript
import { ChevronLeft, ChevronRight, Info, X } from "lucide-react"
```

### 2. Update navControls — add X button at the end
```typescript
const navControls = (
  <div className="flex items-center gap-1.5 shrink-0">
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

### 3. Update DialogContent — hide built-in close button
```tsx
<DialogContent
  showCloseButton={false}
  className="max-h-[90svh] overflow-y-auto sm:max-w-3xl lg:max-w-4xl"
>
```

### 4. Update SheetContent — no built-in X to hide (Sheet has its own)
For Sheet, the close button is handled differently. We'll keep our X button in navControls.

## Key Changes
- `showCloseButton={false}` pada DialogContent
- Tambah tombol X manual di navControls dengan `variant="ghost"`
- Gap antara buttons: `gap-1.5` (6px) agar tidak terlalu mepet

## Files Modified
1. `features/production-flow/ui/components/oee-comparison-detail-view.tsx`

## Verification
- Manual: Buka dialog → pastikan tombol X, prev, counter, next semua terlihat jelas dan tidak overlap
- Responsive: Test di 390px, 834px, 1280px
