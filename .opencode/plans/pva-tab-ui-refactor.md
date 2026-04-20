# Plan: PvA Tab UI Refactor - 3 Tab Separated dengan Shared State

## Goal
Ubah tampilan PvA dari 3 tabel stacked vertikal menjadi 3 tab terpisah dengan toolbar shared di atas.

## Constraints (dari user)
- **State**: 1 shared `columnWidths` untuk semua tab (tidak ada lagi `gramasiColumnWidths` terpisah)
- **Export buttons**: tetap visible untuk semua tab (masing-masing export data tab-nya sendiri)
- **Auto-fit**: 1 button shared untuk semua tab
- **Tidak ada perubahan logic/perhitungan**: fokus UI saja (tab switching + cleanup duplikasi toolbar)

---

## Analisis Kode Saat Ini

### State yang sudah shared (tidak perlu diubah)
- `density`, `headerMode`, `dateDisplayMode`
- `jumpRowInput`, `jumpColInput`
- `hideAwalMeta`, `hideUpdateMeta`, `hideLhpMeta`
- `hideDailyAwalColumns`, `hideDailyUpdateColumns`, `hideDailyActualColumns`
- `hideDailyPctAwalColumns`, `hideDailyPctUpdateColumns`
- `hidePeriodColumns`, `hideYtdColumns`, `hideGrandColumns`
- `cutoffDay`, `decimalPlaces`, `percentDecimalPlaces`

### State yang perlu di-unify
- `columnWidths` (shared) ← ganti `gramasiColumnWidths`
- Hapus state duplikat yang tidak perlu

### Data builders (tidak diubah)
- `mergedAoa` → PvA utama
- `clusterMergedAoa` → PvA Cluster
- `gramasiSourceAoa` → PvA Gramasi

### Export handlers (tidak diubah logic-nya)
- `handleExportCsv`, `handleExportExcel` → PvA utama
- `handleExportClusterCsv`, `handleExportClusterExcel` → Cluster
- `handleExportGramasiCsv`, `handleExportGramasiExcel` → Gramasi

---

## Implementasi

### 1. Tambahkan Tab UI State

**File**: `features/production-flow/ui/components/plan-vs-actual-tab.tsx`

Tambahkan state baru setelah line 654 (setelah state yang ada):

```typescript
const [activeTab, setActiveTab] = useState<"pva" | "cluster" | "gramasi">("pva")
```

### 2. Unify Column Widths State

**Hapus** state `gramasiColumnWidths` dan `isAutoFittingGramasi` (line 631-635):
```typescript
// HAPUS:
const [gramasiColumnWidths, setGramasiColumnWidths] = useState<number[]>([])
const [isAutoFittingGramasi, setIsAutoFittingGramasi] = useState(false)
```

**Ganti** semua referensi `gramasiColumnWidths` → `columnWidths`
**Ganti** semua referensi `isAutoFittingGramasi` → `isAutoFitting`

### 3. Cleanup Gramasi Aliases

**Hapus** semua alias state untuk gramasi (line 661-692):
```typescript
// HAPUS blok ini (lines 661-692):
const gramasiDensity = density
const setGramasiDensity = setDensity
// ... dst sampai setGramasiCutoffDay
```

**Ganti** langsung pakai state asli di Gramasi tab.

### 4. Tambahkan Tabs Component di Render

**Lokasi**: Setelah toolbar utama (line 1997), sebelum Grid.

**Struktur**:
```tsx
{/* Tabs */}
<div className="border-b border-border">
  <div className="flex gap-1">
    <Button
      variant={activeTab === "pva" ? "default" : "ghost"}
      size="sm"
      onClick={() => setActiveTab("pva")}
      className="h-8 text-xs"
    >
      Plan vs Actual
    </Button>
    <Button
      variant={activeTab === "cluster" ? "default" : "ghost"}
      size="sm"
      onClick={() => setActiveTab("cluster")}
      className="h-8 text-xs"
    >
      PvA Cluster
    </Button>
    <Button
      variant={activeTab === "gramasi" ? "default" : "ghost"}
      size="sm"
      onClick={() => setActiveTab("gramasi")}
      className="h-8 text-xs"
    >
      PvA per Gramasi
    </Button>
  </div>
</div>

{/* Conditional render per tab */}
{activeTab === "pva" && (
  <div style={pvaStyleCssVars}>
    <VirtualizedGrid ...pvaProps />
  </div>
)}

{activeTab === "cluster" && (
  <div className="space-y-2 rounded-lg border border-border/60 bg-muted/10 p-3 sm:space-y-3 sm:p-4">
    {/* Cluster-specific toolbar (subset) */}
    {/* Cluster Grid */}
  </div>
)}

{activeTab === "gramasi" && (
  <div className="space-y-2 rounded-lg border border-border/60 bg-muted/10 p-3 sm:space-y-3 sm:p-4">
    {/* Gramasi-specific toolbar (subset) */}
    {/* Gramasi Grid */}
  </div>
)}
```

### 5. Pindahkan Toolbar Subset ke Dalam Tab

**Toolbar utama (shared)** tetap di atas tabs, berisi:
- Density, Header Mode, Date Display Mode
- Hide Awal/Update/LHP toggles
- Hide Daily/Period/YTD/GRAND toggles
- Cut-off day, Decimal places
- Style PvA popover
- **Export buttons (3 pasang, visible semua)**
- Jump to inputs
- Auto-fit button (shared)

**Toolbar per tab (subset)** hanya berisi:
- Cluster: tidak perlu toolbar tambahan (semua sudah shared)
- Gramasi: Config Gramasi button + allowed gramasis input + variant mappings

### 6. Hapus Duplikasi Toolbar di Cluster Section

**Hapus** seluruh blok toolbar cluster (line 2026-2230) yang berisi:
- Duplikasi Density, Header Mode, Date Display Mode
- Duplikasi Hide toggles
- Duplikasi Cut-off, Decimal places

**Sisakan** hanya:
- Section header "PvA Cluster" dengan deskripsi
- Grid VirtualizedGrid untuk cluster

### 7. Hapus Duplikasi Toolbar di Gramasi Section

**Hapus** seluruh blok toolbar gramasi yang duplikat.

**Sisakan** hanya:
- Section header "PvA per Gramasi" dengan deskripsi
- Config Gramasi popover (tetap ada karena spesifik gramasi)
- Grid VirtualizedGrid untuk gramasi

### 8. Update Export Handlers Context

**Tidak ada perubahan** pada export handlers karena sudah terpisah:
- `handleExportCsv` / `handleExportExcel` → pakai `filteredDisplayAoa`
- `handleExportClusterCsv` / `handleExportClusterExcel` → pakai `clusterFilteredDisplayAoa`
- `handleExportGramasiCsv` / `handleExportGramasiExcel` → pakai `gramasiFilteredDisplayAoa`

Pastikan export buttons tetap visible di toolbar utama dan masing-masing export data yang benar.

### 9. Update Auto-fit Handler

**Opsi A (1 handler shared)**:
```typescript
async function handleAutoFit() {
  if (activeTab === "pva" && pvaTableModel && pvaPreview) {
    const widths = await computeAutoFitColumnWidths(...)
    setColumnWidths(widths)
  } else if (activeTab === "cluster" && pvaClusterTableModel && pvaClusterPreview) {
    const widths = await computeAutoFitColumnWidths(...)
    setColumnWidths(widths)
  } else if (activeTab === "gramasi" && gramasiTableModel && gramasiPreview) {
    const widths = await computeAutoFitColumnWidths(...)
    setColumnWidths(widths)
  }
}
```

**Opsi B (tetap 3 handler terpisah)**: biarkan seperti sekarang, tapi `handleGramasiAutoFit` sekarang set `columnWidths` bukan `gramasiColumnWidths`.

---

## File yang Diubah

**Hanya 1 file**:
- `features/production-flow/ui/components/plan-vs-actual-tab.tsx`

**File yang TIDAK diubah**:
- Semua builder files (`plan-vs-actual-builder.ts`, `plan-vs-actual-cluster-builder.ts`, `plan-vs-actual-gramasi-builder.ts`)
- Export handlers logic
- Data subscriptions
- Analytics files (sudah dihapus sebelumnya)

---

## Verification Checklist

### Build & Typecheck
```bash
npx tsc --noEmit
pnpm build
```

### Visual/UI
- [ ] 3 tabs terlihat di atas grid
- [ ] Tab aktif highlighted
- [ ] Toolbar di atas tabs (shared)
- [ ] Hanya 1 grid visible per tab
- [ ] Tidak ada toolbar duplikat di dalam tab

### Functional
- [ ] Tab switching bekerja
- [ ] Filter toggle (hide X) berpengaruh ke semua tab
- [ ] Density/Header Mode/Date Display Mode shared
- [ ] Column widths shared (auto-fit di tab 1, switch ke tab 2, width tetap)
- [ ] Export buttons:
  - [ ] CSV/Excel PvA → export data PvA utama
  - [ ] CSV/Excel Cluster → export data cluster
  - [ ] CSV/Excel Gramasi → export data gramasi
- [ ] Auto-fit button bekerja di semua tab
- [ ] Config Gramasi masih ada di tab Gramasi
- [ ] Style PvA popover shared

### Data Integrity (CRITICAL)
- [ ] PvA utama: data sama seperti sebelum refactor
- [ ] Cluster: data sama seperti sebelum refactor
- [ ] Gramasi: data sama seperti sebelum refactor
- [ ] Tidak ada perubahan perhitungan/aggregation logic

---

## Estimated Complexity

**Scope**: UI-only refactor
**Risk**: Low-Medium (tidak ada logic change, hanya reorganisasi render)
**Testing focus**: Visual layout + tab switching + shared state behavior

---

## Notes

- User explicitly said: "fokus ke ui saja" dan "tidak ada perubahan logic, perhitungan dll"
- State unification (`gramasiColumnWidths` → `columnWidths`) adalah satu-satunya "logic" change, tapi ini simplification bukan behavior change
- Export buttons tetap 6 (3 pasang) di toolbar utama, visible semua, masing-masing export data tab-nya sendiri
- Auto-fit button 1 shared, apply ke tab aktif
