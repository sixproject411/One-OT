# RP Wafer Extra Sheet Validation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let RP Wafer Awal and Update uploads process a valid RP sheet even when workbooks contain unrelated worksheets, while disclosing ignored worksheet names.

**Architecture:** Keep global `detectPreset()` unchanged. Add `rp-wafer` to `isSlotPresetWorkbook()` and have only RP slots validate their required workbook signature. The existing RP post-filter selects the `RP*` worksheet; success text appends every workbook sheet not selected.

**Tech Stack:** TypeScript strict, React 19, SheetJS via `xlsx-js-style`, Next.js 16.

## Global Constraints

- Scope only RP Wafer Awal and RP Wafer Update.
- Do not change global detection order or OEE Report aliases.
- Do not add dependencies.
- Use `@/` imports, kebab-case filenames, and no TypeScript enums.
- Preserve `detectPreset()` for diagnostics and generic auto-detection.

---

### Task 1: RP Slot Signature Validation

**Files:**
- Modify: `features/production-flow/model/presets/preset-registry.ts:262-267`
- Test: `features/production-flow/model/presets/preset-registry.test.ts`

**Interfaces:**
- Consumes: `isRpWaferWorkbook(workbook: XLSX.WorkBook): boolean`.
- Produces: `isSlotPresetWorkbook(workbook, preset: "lhp-input-fg" | "oee-entry" | "rp-wafer"): boolean`.

- [ ] **Step 1: Write failing test**

```ts
assert.equal(isSlotPresetWorkbook(workbook, "rp-wafer"), true)
```

The test workbook contains `RP September 26` with A1 `RENCANA PRODUKSI HARIAN` and unrelated `Sheet1`.

- [ ] **Step 2: Verify test fails**

Run: `npx tsx features/production-flow/model/presets/preset-registry.test.ts`

Expected: TypeScript rejects `"rp-wafer"` because current helper only accepts LHP and OEE Entry slots.

- [ ] **Step 3: Implement minimal validation**

```ts
if (preset === "lhp-input-fg") return isLhpInputFgWorkbook(workbook)
if (preset === "oee-entry") return isOeeEntryWorkbook(workbook)
return isRpWaferWorkbook(workbook)
```

- [ ] **Step 4: Verify test passes**

Run: `npx tsx features/production-flow/model/presets/preset-registry.test.ts`

Expected: `preset-registry slot validation tests passed`.

### Task 2: RP Processing Result

**Files:**
- Modify: `features/production-flow/ui/components/rencana-produksi/rencana-produksi-tab.tsx:1210-1285`

**Interfaces:**
- Consumes: `isSlotPresetWorkbook(workbookForRun, "rp-wafer")` and `postFiltered.defaultSheetName`.
- Produces: RP success message that appends `Sheet diabaikan: <names>.` when names exist.

- [ ] **Step 1: Replace global detection gate**

```ts
const detected = detectPreset(workbookForRun)
if (!isSlotPresetWorkbook(workbookForRun, "rp-wafer")) {
  throw new Error(`Preset terdeteksi ${detected}, bukan RP Wafer`)
}
```

- [ ] **Step 2: Derive ignored sheets after RP post-filter**

```ts
const ignoredSheetNames = workbookForRun.SheetNames.filter((name) => name !== sheetName)
const ignoredSheetsNote = ignoredSheetNames.length > 0
  ? ` Sheet diabaikan: ${ignoredSheetNames.join(", ")}.`
  : ""
```

- [ ] **Step 3: Append note to success message**

```ts
message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}${ignoredSheetsNote}`
```

### Task 3: Verify Actual Workbooks

**Files:**
- Verify: `features/production-flow/input/010926 RP Wafer September Awal.xlsx`
- Verify: `features/production-flow/input/100926 RP Wafer September Update.xlsx`

- [ ] **Step 1: Verify both signatures**

Run a TSX script that reads both files and prints global detection plus `isSlotPresetWorkbook(workbook, "rp-wafer")`.

Expected: Awal global `rp-wafer`, Update global `oee-report`, both RP-slot validation `true`.

- [ ] **Step 2: Run project checks**

Run: `pnpm lint && npx tsc --noEmit && pnpm build`

Expected: all exit code 0.
