# Draft: EEPE Pershift TOTAL Bug - Analysis & Fix

## Root Cause Identified

In `eepe-manual-pershift-bs-processing.ts`, the `fillDailyTotalColumns` function (lines 133-208) is responsible for calculating TOTAL column values.

### The Bug Flow:

1. **PERSHIFT export calls** `pivotEepeManualPershiftDisplayAoa(pershiftPivotSourceAoa)` where `pershiftPivotSourceAoa = eepeDerived?.aoaWithTotalGroup`

2. **`aoaWithTotalGroup` for pershift** is created in `bs-processing-derived.ts:239`:
   ```typescript
   const aoaWithTotalGroup = injectEepeManualAllLinesTotalRows(aoaWithRasaTotal);
   ```

3. **For pershift data**, `injectEepeManualRasaTotalRows` RETURNS EARLY because `hasExistingRasaTotal = true` (pershift already has rasa="TOTAL" rows)

4. **`injectEepeManualAllLinesTotalRows`** also SKIPS processing for rasa="TOTAL" rows (line 784-787):
   ```typescript
   if (!isNumericLine(lineLabel) || rasa !== "TOTAL" || !metricUpper || isPercentMetric(metric)) {
     continue;
   }
   ```

5. **Result**: INPUT rows for rasa="TOTAL" might NOT be in `aoaWithTotalGroup` if pershift source data doesn't have them

6. **`fillDailyTotalColumns`** (lines 147-180) looks for INPUT row:
   ```typescript
   const inputKey = [line, rasa, "INPUT", "KG"].join("|");
   inputRow = rowsByKey.get(inputKey) ?? rowsByKey.get(inputKeyAlt);
   ```

7. **INPUT row not found → fallback to summing percentages** (lines 181-194):
   ```typescript
   } else if (isPercent) {
     const totalValue = SOURCE_SHIFT_ORDER.reduce((sum, _shift, shiftIndex) => {
       const numeric = toNumber(row[baseColIndex + shiftIndex] ?? null);
       return numeric === null ? sum : sum + numeric;
     }, 0);
     // This is WRONG - sums percentages instead of calculating KG/INPUT
   ```

## Why EEPE Manual Works But Pershift Doesn't

- **EEPE Manual**: `injectEepeManualRasaTotalRows` CREATES rasa="TOTAL" rows including INPUT, because `hasExistingRasaTotal = false`
- **Pershift**: Source data ALREADY has rasa="TOTAL" rows, so injection is SKIPPED. If source doesn't have INPUT rows for rasa="TOTAL", they don't exist.

## The Fix Required

The `fillDailyTotalColumns` function in `eepe-manual-pershift-bs-processing.ts` needs to handle the case where INPUT row doesn't exist by:

1. **Option A**: Look for INPUT row across different rasa values (e.g., BP, CH) and sum them
2. **Option B**: Use a different calculation method for pershift TOTAL

## Files Involved

1. `features/production-flow/ui/lib/eepe-manual-pershift-bs-processing.ts` - `fillDailyTotalColumns` (lines 133-208)
2. `features/production-flow/ui/components/bs-processing-tab.tsx` - Export uses `filteredAoa` which calls `pivotEepeManualPershiftDisplayAoa`

## Next Steps

1. Modify `fillDailyTotalColumns` to handle missing INPUT row case
2. If INPUT not found for rasa="TOTAL", look for INPUT across BP/CH rasa values
3. Test with pershift export to verify fix
