# Per-Item Tabs in OEE Detail Popup

## Goal
When a comparison row has 2+ items, show tabbed detail: "Total" (aggregated) + one tab per item with its own metric breakdown.

## Architecture

### Current State
- `GroupAggregate` stores summed metrics (calendarTimeSum, noOrderSum, etc.) — no per-item breakdown
- `rateItemMap` stores per-item rate data (AR/PR/QR/OEE) only — not main metrics
- `OeeComparisonTableRow` has only aggregated values
- Detail popup shows one aggregated metric table

### Target State
- `GroupAggregate` also stores per-item metrics via `itemMetricMap`
- `OeeComparisonTableRow` gets `itemMetrics: Record<string, ItemMetricRow>`
- Detail popup uses Tabs: "Total" + one tab per item

## Changes

### 1. `oee-comparison.ts` — Add per-item metric types

**New interface** (after `RateItemAggregate`):
```typescript
interface ItemMetricAggregate {
  calendarTimeSum: number
  noOrderSum: number
  breakTimeSum: number
  maintenanceSum: number
  trialSum: number
  scheduleLossSum: number
  plannedDtSum: number
  unplannedDtSum: number
  setUpSum: number
  changeOverSum: number
  shutDownSum: number
  machineDowntimeSum: number
  productionDowntimeSum: number
  materialDowntimeSum: number
  otherDowntimeSum: number
  standardOutputSum: number
  goodOutputKgSum: number
  actualOutputSum: number
  rowCount: number
}
```

**Update `GroupAggregate`** — add field:
```typescript
itemMetricMap: Map<string, ItemMetricAggregate>
```

**New interface** (for row output):
```typescript
interface ItemMetricRow {
  itemCode: string
  itemDescription: string
  entryCalendarTime: number | null
  reportCalendarTime: number | null
  entryNoOrder: number | null
  reportNoOrder: number | null
  // ... all 12 metric pairs same as OeeComparisonTableRow
}
```

**Update `OeeComparisonTableRow`** — add field:
```typescript
itemMetrics: Record<string, ItemMetricRow>
```

**Update `getOrCreateGroup`** — add `itemMetricMap: new Map<string, ItemMetricAggregate>()` to created object.

**New helper**:
```typescript
function getOrCreateItemMetricAggregate(map: Map<string, ItemMetricAggregate>, itemKey: string): ItemMetricAggregate
```

**Update `collectEntryGroups()`** — after summing group-level metrics, also sum into per-item aggregate:
```typescript
const itemMetric = getOrCreateItemMetricAggregate(group.itemMetricMap, itemCode)
itemMetric.rowCount += 1
itemMetric.calendarTimeSum += parseLocalizedNumber(row[columns.calendarTimeCol] ?? null) ?? 0
// ... same for all 18 metric fields
```

**Update `collectReportGroups()`** — same pattern for Report.

**Update `buildOeeComparisonBase()`** — after building aggregated row values, also build per-item metrics:
```typescript
const itemMetrics: Record<string, ItemMetricRow> = {}
const allItemCodes = new Set<string>([...entryItemCodes, ...reportItemCodes])
for (const itemCode of allItemCodes) {
  const entryItemMetric = entryGroup?.itemMetricMap.get(itemCode) ?? null
  const reportItemMetric = reportGroup?.itemMetricMap.get(itemCode) ?? null
  itemMetrics[itemCode] = {
    itemCode,
    itemDescription: entryGroup?.itemDescriptions.get(itemCode) ?? reportGroup?.itemDescriptions.get(itemCode) ?? "-",
    entryCalendarTime: entryItemMetric ? entryItemMetric.calendarTimeSum : null,
    reportCalendarTime: reportItemMetric ? reportItemMetric.calendarTimeSum : null,
    // ... all 12 metric pairs
  }
}
```

**Pass `itemMetrics`** in the row push at line ~1562.

### 2. `oee-comparison-detail-view.tsx` — Add Tabs UI

**Import Tabs**:
```typescript
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
```

**Wrap DetailBody content** in Tabs when multi-item:
```typescript
function DetailBody({ row }: { row: OeeComparisonRow }) {
  const itemCodes = Object.keys(row.itemMetrics ?? {})
  const hasItemTabs = itemCodes.length >= 2

  if (!hasItemTabs) {
    return <SingleItemBody row={row} />
  }

  return (
    <Tabs defaultValue="total" className="w-full">
      <TabsList className="w-full overflow-x-auto">
        <TabsTrigger value="total" className="text-xs">Total</TabsTrigger>
        {itemCodes.map((code) => (
          <TabsTrigger key={code} value={code} className="text-xs whitespace-nowrap">
            {code}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="total">
        <TotalBody row={row} />
      </TabsContent>

      {itemCodes.map((code) => (
        <TabsContent key={code} value={code}>
          <ItemBody row={row} itemMetric={row.itemMetrics[code]} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
```

**Extract current body** into `SingleItemBody` / `TotalBody` — same content as current `DetailBody`.

**New `ItemBody` component** — shows per-item metric table:
```typescript
function ItemBody({ row, itemMetric }: { row: OeeComparisonRow; itemMetric: ItemMetricRow }) {
  return (
    <div className="space-y-4">
      {/* Item header */}
      <div className="rounded-md border bg-muted/30 p-3">
        <p className="text-[11px] text-muted-foreground">Item</p>
        <p className="text-sm font-semibold">{itemMetric.itemCode}</p>
        {itemMetric.itemDescription !== "-" && (
          <p className="text-xs text-muted-foreground">{itemMetric.itemDescription}</p>
        )}
      </div>

      {/* Per-item metric table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Parameter</TableHead>
              <TableHead className="text-xs text-right">Entry</TableHead>
              <TableHead className="text-xs text-right">Report</TableHead>
              <TableHead className="text-xs text-right">Selisih</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {/* 12 metric rows: Calendar, No Order, Break Time, Maintenance, Trial, Schedule Loss, Planned DT, Unplanned DT, Std Output, Good Kg, Actual, Item Distinct */}
            <TableRow>
              <TableCell className="text-xs">Calendar Time</TableCell>
              <TableCell className="text-right text-xs">{formatNumber(itemMetric.entryCalendarTime)}</TableCell>
              <TableCell className="text-right text-xs">{formatNumber(itemMetric.reportCalendarTime)}</TableCell>
              <TableCell className="text-right text-xs">{formatNumber((itemMetric.entryCalendarTime ?? 0) - (itemMetric.reportCalendarTime ?? 0))}</TableCell>
            </TableRow>
            {/* ... repeat for all 12 metrics */}
          </TableBody>
        </Table>
      </div>

      {/* DT Breakdown (Entry only) */}
      <div className="space-y-2">
        <p className="text-xs font-medium">Rincian Planned DT & Unplanned DT</p>
        {/* Same table structure as current detail but using itemMetric values */}
      </div>

      {/* Per-item AR/PR/QR/OEE */}
      {/* Find the matching rateComparison for this item */}
      {(() => {
        const rateComp = row.rateComparisons.find(r => r.itemKey === itemMetric.itemCode)
        if (!rateComp) return <p className="text-xs text-muted-foreground">Tidak ada data rate untuk item ini.</p>
        return (
          <div className="space-y-2">
            <p className="text-xs font-medium">AR/PR/QR/OEE</p>
            <Table>...</Table> {/* Same as current rate table */}
          </div>
        )
      })()}
    </div>
  )
}
```

### 3. Responsive Considerations
- TabsList: `overflow-x-auto` for many items on mobile (390px)
- TabsTrigger: `text-xs whitespace-nowrap` to prevent wrapping
- On mobile with 5+ items, tabs will scroll horizontally
- Table content already has `overflow-x-auto` wrapper

## Files Modified
1. `features/production-flow/ui/lib/oee-comparison.ts` — types, interfaces, collection, row building
2. `features/production-flow/ui/components/oee-comparison-detail-view.tsx` — Tabs UI, ItemBody component

## Verification
- Lint: `pnpm eslint features/production-flow/ui/lib/oee-comparison.ts features/production-flow/ui/components/oee-comparison-detail-view.tsx`
- Typecheck: `npx tsc --noEmit`
- Manual: Open detail for LINE24 Shift 2 (2 items) → see "Total" + "1216-1010133006" + "1216-1010136017" tabs → click each tab to see per-item data
