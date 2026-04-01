# Show Planned DT & Unplanned DT Breakdown in Detail Popup

## Goal
Show breakdown rincian Planned DT dan Unplanned DT di detail popup. Entry menampilkan breakdown + total, Report hanya total.

## Data Source Analysis

### Entry (3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan.xlsx)
- **Planned DT breakdown**: SET UP, CHANGE OVER, SHUT DOWN (3 kolom terpisah)
- **Unplanned DT breakdown**: Machine Downtime, Production Downtime, Material Downtime, Other Downtime (4 kolom terpisah)
- **Planned DT total**: kolom "PLANNED DOWNTIME" (sudah agregat)
- **Unplanned DT total**: kolom "UNPLANNED DOWNTIME" (sudah agregat)

### Report (Reports.xls)
- **TotalPlannedDT**: 1 kolom agregat (tanpa breakdown)
- **TotalUnplannedDT**: 1 kolom agregat (tanpa breakdown)

## Changes to `oee-comparison.ts`

### 1. `EntryColumns` interface — add 7 breakdown column fields
```typescript
setUpCol: number
changeOverCol: number
shutDownCol: number
machineDowntimeCol: number
productionDowntimeCol: number
materialDowntimeCol: number
otherDowntimeCol: number
```

### 2. `findEntryColumns()` — detect 7 new columns
- SET UP / SETUP
- CHANGE OVER / CHANGEOVER
- SHUT DOWN / SHUTDOWN
- MACHINE DOWNTIME
- PRODUCTION DOWNTIME
- MATERIAL DOWNTIME
- OTHER DOWNTIME

### 3. `GroupAggregate` interface — add 7 breakdown sum fields
```typescript
setUpSum: number
changeOverSum: number
shutDownSum: number
machineDowntimeSum: number
productionDowntimeSum: number
materialDowntimeSum: number
otherDowntimeSum: number
```

### 4. `OeeComparisonTableRow` interface — add 7 entry breakdown fields + 7 null report fields
```typescript
// Entry breakdown
entrySetUp: number | null
entryChangeOver: number | null
entryShutDown: number | null
entryMachineDowntime: number | null
entryProductionDowntime: number | null
entryMaterialDowntime: number | null
entryOtherDowntime: number | null
// Report has no breakdown (always null)
```

### 5. `collectEntryGroups()` — extract and sum breakdown columns
Add 7 lines to sum each breakdown column per group.

### 6. `collectReportGroups()` — no changes (Report has no breakdown)

### 7. `buildOeeComparisonBase()` — populate breakdown fields
Entry breakdown from group sums, Report breakdown always null.

## Changes to `oee-comparison-detail-view.tsx`

### Add breakdown section after the metric comparison table
Insert between the main metric table and the "Per Item AR/PR/QR/OEE" section:

```tsx
<div className="space-y-2">
  <p className="text-xs font-medium">Rincian Planned DT & Unplanned DT</p>
  <div className="overflow-x-auto rounded-md border">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="text-xs">Parameter</TableHead>
          <TableHead className="text-xs text-right">Entry</TableHead>
          <TableHead className="text-xs text-right">Report</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {/* Planned DT section */}
        <TableRow><TableCell colSpan={3} className="bg-muted/50 text-xs font-medium">Planned DT</TableCell></TableRow>
        <TableRow>
          <TableCell className="text-xs">SET UP</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entrySetUp)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs">CHANGE OVER</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entryChangeOver)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs">SHUT DOWN</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entryShutDown)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs font-medium">Total Planned DT</TableCell>
          <TableCell className="text-right text-xs font-medium">{formatNumber(row.entryPlannedDt)}</TableCell>
          <TableCell className="text-right text-xs font-medium">{formatNumber(row.reportPlannedDt)}</TableCell>
        </TableRow>
        
        {/* Unplanned DT section */}
        <TableRow><TableCell colSpan={3} className="bg-muted/50 text-xs font-medium">Unplanned DT</TableCell></TableRow>
        <TableRow>
          <TableCell className="text-xs">Machine Downtime</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entryMachineDowntime)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs">Production Downtime</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entryProductionDowntime)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs">Material Downtime</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entryMaterialDowntime)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs">Other Downtime</TableCell>
          <TableCell className="text-right text-xs">{formatNumber(row.entryOtherDowntime)}</TableCell>
          <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-xs font-medium">Total Unplanned DT</TableCell>
          <TableCell className="text-right text-xs font-medium">{formatNumber(row.entryUnplannedDt)}</TableCell>
          <TableCell className="text-right text-xs font-medium">{formatNumber(row.reportUnplannedDt)}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</div>
```

## Files Modified
1. `features/production-flow/ui/lib/oee-comparison.ts` — add breakdown extraction
2. `features/production-flow/ui/components/oee-comparison-detail-view.tsx` — add breakdown display

## Verification
- Lint: `pnpm eslint features/production-flow/ui/lib/oee-comparison.ts features/production-flow/ui/components/oee-comparison-detail-view.tsx`
- Typecheck: `npx tsc --noEmit`
- Manual: Open detail popup, verify breakdown table shows Entry values and Report "-" for breakdown rows
