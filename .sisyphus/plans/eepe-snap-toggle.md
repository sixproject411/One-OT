# Work Plan: EEPE Snap 0.05 Toggle Feature

## TL;DR

> **Quick Summary**: Tambahkan toggle snap 0.05 untuk mode per-metric di fitur Pengolahan BS - EEPE Manual
> 
> **Deliverables**:
> - Toggle snap ON/OFF di Card Estimasi (hanya muncul saat mode per-metric)
> - Logika snapping tidak aktif saat toggle OFF
> 
> **Estimated Effort**: Short
> **Parallel Execution**: NO - sequential (3 tasks)
> **Critical Path**: T1 → T2 → T3

---

## Context

### Original Request
User ingin toggle snap 0.05 yang:
- Hanya aktif saat mode **per-metric** dipilih
- Default: OFF (tidak snapping)
- Toggle diletakkan di Card Estimasi yang sama dengan dropdown "Isi per-metric"

### Research Findings
- Logika snapping ada di `eepe-manual-bs-processing.ts` line 93 dan 897-930
- `ESTIMASI_SNAP_STEP_INT = 5` (0.05 dalam persentase)
- `snapToStepInt()` rounds nilai ke step tertentu

---

## Work Objectives

### Core Objective
Menambahkan toggle untuk mengaktifkan/menonaktifkan snap ke 0.05 saat input nilai metric pada mode per-metric.

### Concrete Deliverables
1. Toggle Switch UI di Card Estimasi (hanya muncul saat mode per-metric)
2. State `snapToStepEnabled` dengan default `false`
3. Input fields tetap menerima nilai aslinya, snapping hanya untuk hitungan internal

### Definition of Done
- [ ] Toggle muncul di UI saat mode per-metric dipilih
- [ ] Toggle OFF → nilai input disimpan apa adanya
- [ ] Toggle ON → nilai di-snap ke 0.05 sebelum disimpan

### Must Have
- Toggle hanya muncul saat line mode = per-metric
- Default = OFF (tidak snap)

### Must NOT Have
- Tidak mengubah default baseline logic
- Tidak mempengaruhi mode Total

---

## Execution Strategy

### Sequential Tasks

**Task 1: Add state dan render toggle UI**
- Tambahkan state `const [snapToStepEnabled, setSnapToStepEnabled] = useState(false)`
- Render Switch component setelah dropdown "Isi per-metric"
- Conditional render: hanya saat lineMode === "per-metric"

**Task 2: Buat helper snapping function**
- fungsi `applySnapToStep(value: number, enabled: boolean): number`
- Jika enabled = true, snap ke 0.05
- Jika enabled = false, return nilai asli

**Task 3: Integrasi snapping ke input handling**
- Saat menyimpan input metric, apply snapping jika toggle ON
- Saat load dari table, apply snapping jika toggle ON

---

## TODOs

- [x] 1. Add snap toggle state dan UI component

  **What to do**:
  - Tambahkan `const [snapToStepEnabled, setSnapToStepEnabled] = useState(false)` di state declarations
  - Tambahkan `Switch` dan `Label` import dari shadcn/ui
  - Render toggle setelah Select "Isi per-metric" dengan conditional: `{lineMode === "per-metric" && (...toggle...)}`
  - Toggle label: "Snap ke 0.05"

  **Acceptance Criteria**:
  - [ ] Toggle hanya muncul saat mode = per-metric
  - [ ] Toggle default OFF

- [x] 2. Create snapping helper function

  **What to do**:
  - Buat fungsi applySnapLogic(value: number, enabled: boolean): number
  - Jika enabled = false: return nilai asli
  - Jika enabled = true: snap ke 0.05 (dibagi 100 × 5 / 100)

  **Acceptance Criteria**:
  - [ ] applySnapLogic(1.23, false) → 1.23
  - [ ] applySnapLogic(1.23, true) → 1.25
  - [ ] applySnapLogic(1.22, true) → 1.20

- [x] 3. Integrate snapping ke input flow

  **What to do**:
  - Di handle change input metric: apply snapping jika toggle ON
  - Update input value setelah snapping (bukan nilai asli)
  - Simpan ke Firestore dengan nilai yang sudah di-snap

  **Acceptance Criteria**:
  - [ ] Input "1.23" dengan snap ON → tersimpan "1.25"
  - [ ] Input "1.23" dengan snap OFF → tersimpan "1.23"

---

## Success Criteria

### Verification Commands
```bash
# Manual test di browser:
# 1. Pilih line dengan mode "Isi per-metric"
# 2. Toggle snap OFF → input metric simpan nilai apa adanya
# 3. Toggle ON → input metric snap ke kelipatan 0.05
pnpm lint
npx tsc --noEmit
```