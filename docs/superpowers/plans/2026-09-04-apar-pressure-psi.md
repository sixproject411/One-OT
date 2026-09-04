# APAR Tekanan Tabung PSI + Tombol Kembali Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tambah field tekanan tabung PSI opsional di inspeksi APAR plus tombol kembali di halaman public.

**Architecture:** Ikuti pola `grossWeightKg` yang sudah ada: Zod preprocess untuk input kosong, simpan di event Firestore saja tanpa update asset, tampil di riwayat. Tombol kembali pakai `router.push` yang sudah ada.

**Tech Stack:** Next.js 16.1.3 App Router, React 19, Zod v3, react-hook-form + zodResolver, Firebase Firestore, shadcn UI, lucide-react, pnpm only.

## Global Constraints

- Package manager `pnpm` only — tidak pakai npm/yarn.
- Import `@/` absolute paths, `import type` untuk type-only.
- File kebab-case, tidak ada TypeScript `enum` (gunakan `as const`).
- `'use client'` hanya bila hooks/browser API dibutuhkan (semua file UI target sudah client).
- `cn()` dari `@/lib/utils` untuk komposisi class.
- Feedback user pakai sonner `toast`, diagnostik dev pakai `console.error`.
- Pesan validasi Bahasa Indonesia.
- Setelah ubah TS: `pnpm lint` + `npx tsc --noEmit`; setelah ubah route/config/shared infra: `pnpm build`.

---

## File Structure

| File | Tanggung jawab |
|------|---------------|
| `features/apar-management/model/schema.ts:14-20,49-56` | Helper `emptyToUndefined` + field `pressurePsi` di `inspectionFormSchema` |
| `features/apar-management/model/types.ts:64-66` | Field `pressurePsi?: number \| null` di `AparEvent` |
| `features/apar-management/data/events-firestore.ts:88-110` | Simpan `pressurePsi` di event inspeksi |
| `features/apar-management/ui/inspection-form.tsx:40,51,91-111` | Input PSI + default/reset |
| `features/apar-management/ui/inspection-history-tab.tsx:17-24` | Tampil `· 150 PSI` di riwayat |
| `features/apar-management/ui/apar-public-client.tsx:1-62` | Tombol kembali + import `ArrowLeft` |
| `features/apar-management/model/apar-rules.test.ts:76-101` | Test schema PSI |
| `features/apar-management/data/apar-firestore.test.ts:118-187` | Test integrasi simpan PSI (emulator) |

---

### Task 1: Schema pressurePsi + test gagal dulu

**Files:**
- Modify: `features/apar-management/model/schema.ts:14-20`
- Modify: `features/apar-management/model/schema.ts:49-57`
- Modify: `features/apar-management/model/apar-rules.test.ts:76-101`
- Test: `features/apar-management/model/apar-rules.test.ts`

**Interfaces:**
- Consumes: `weightKg` helper existing, `inspectionFormSchema` existing.
- Produces: `inspectionFormSchema` dengan `pressurePsi?: number` (output type `number | undefined`).

- [ ] **Step 1: Tambah test gagal untuk PSI opsional**

```ts
test("allows inspection without pressurePsi (CO2)", () => {
  assert.equal(
    inspectionFormSchema.safeParse({
      area: "Produksi",
      location: "Line 18",
      checklist: allOkChecklist,
      temporaryAction: "",
      grossWeightKg: 15.77,
    }).success,
    true
  )
})

test("allows inspection with integer PSI", () => {
  const parsed = inspectionFormSchema.safeParse({
    area: "Produksi",
    location: "Line 18",
    checklist: allOkChecklist,
    temporaryAction: "",
    grossWeightKg: 15.77,
    pressurePsi: 150,
  })
  assert.equal(parsed.success, true)
  if (parsed.success) assert.equal(parsed.data.pressurePsi, 150)
})

test("rejects invalid PSI values", () => {
  for (const pressurePsi of [0, -5, 150.5, 2000, "abc"]) {
    assert.equal(
      inspectionFormSchema.safeParse({
        area: "Produksi",
        location: "Line 18",
        checklist: allOkChecklist,
        temporaryAction: "",
        grossWeightKg: 15.77,
        pressurePsi,
      }).success,
      false
    )
  }
})
```

Lokasi sisip: setelah test `"requires description for an N.OK inspection"` (akhir blok weight test), sebelum test QR.

- [ ] **Step 2: Jalankan test, pastikan 3 test baru FAIL**

Run: `npx --yes tsx --test features/apar-management/model/apar-rules.test.ts`
Expected: FAIL 3 test baru dengan `pressurePsi does not exist` / unknown key (Zod strip) — `parsed.data.pressurePsi` undefined untuk 150.

- [ ] **Step 3: Implementasi minimal di schema.ts**

Sisip setelah helper `weightKg` (baris 20). Tanpa `z.preprocess` — preprocess merusak `z.infer` untuk `zodResolver` (TS2719); string kosong di-handle di UI Task 3:

```ts
const pressurePsi = z.coerce
  .number({ invalid_type_error: "Tekanan wajib angka" })
  .min(1, "Minimal 1 PSI")
  .max(1000, "Maksimal 1000 PSI")
  .int("PSI bulat")
  .optional()
```

Ubah `inspectionFormSchema` tambah satu baris setelah `grossWeightKg: weightKg(150),`:

```ts
    grossWeightKg: weightKg(150),
    pressurePsi,
```

- [ ] **Step 4: Jalankan test, pastikan PASS**

Run: `npx --yes tsx --test features/apar-management/model/apar-rules.test.ts`
Expected: PASS 12/12 (9 lama + 3 baru).

---

### Task 2: Types + simpan event

**Files:**
- Modify: `features/apar-management/model/types.ts:64-66`
- Modify: `features/apar-management/data/events-firestore.ts:88-110`
- Test: `features/apar-management/data/apar-firestore.test.ts` (emulator, bila jalan)

**Interfaces:**
- Consumes: `inspectionFormSchema` output `pressurePsi?: number` dari Task 1.
- Produces: event Firestore berisi `pressurePsi: number | null`.

- [ ] **Step 1: Tambah type di AparEvent**

Ubah blok weight di `types.ts`:

```ts
  netWeightKg?: number | null
  grossWeightKg?: number | null
  emptyWeightKg?: number | null
  pressurePsi?: number | null
```

- [ ] **Step 2: Simpan di submitAparInspection**

Setelah baris `if (netWeightKg != null && netWeightKg < 0.01) throw new Error("Netto minimal 0.01 kg")` tambah:

```ts
    const pressurePsi = values.pressurePsi ?? null
```

Di `transaction.set(event, {...})` setelah `emptyWeightKg,` tambah:

```ts
      emptyWeightKg,
      pressurePsi,
```

Hasil blok:

```ts
      netWeightKg,
      grossWeightKg,
      emptyWeightKg,
      pressurePsi,
```

- [ ] **Step 3: Verifikasi typecheck**

Run: `npx tsc --noEmit`
Expected: exit 0, tidak ada error `pressurePsi`.

---

### Task 3: UI inspection-form field PSI

**Files:**
- Modify: `features/apar-management/ui/inspection-form.tsx:40`
- Modify: `features/apar-management/ui/inspection-form.tsx:51`
- Modify: `features/apar-management/ui/inspection-form.tsx:91-111`
- Test: manual di `pnpm dev` :3113 buka inspeksi, kosongkan PSI → submit lolos; isi 150 → submit lolos.

**Interfaces:**
- Consumes: `inspectionFormSchema` (`pressurePsi` dari Task 1), pola `Input type=number` existing.
- Produces: nilai `pressurePsi` string dari input → zod coerce → Task 2.

- [ ] **Step 1: defaultValues tambah pressurePsi**

Ubah baris 40:

```tsx
    defaultValues: { area: asset.currentArea, location: asset.currentLocation, checklist: allOkChecklist, description: "", temporaryAction: "", grossWeightKg: "" as unknown as number, pressurePsi: "" as unknown as number },
```

- [ ] **Step 2: reset tambah pressurePsi**

Ubah baris 51:

```tsx
    if (open) form.reset({ area: asset.currentArea, location: asset.currentLocation, checklist: allOkChecklist, description: "", temporaryAction: "", grossWeightKg: "" as unknown as number, pressurePsi: "" as unknown as number })
```

- [ ] **Step 3: Field UI setelah grid brutto/netto**

Sisip setelah penutup `</div>` grid brutto/netto (baris 111) dan sebelum banner `asset.emptyWeightKg == null` (baris 112):

```tsx
            <FormField
              control={form.control}
              name="pressurePsi"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tekanan Tabung (PSI, opsional)</FormLabel>
                  <FormControl>
                    <Input type="number" inputMode="numeric" step="1" min="1" max="1000" placeholder="150 (opsional, kosongkan untuk CO2)" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value === "" ? undefined : e.target.value)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
```

- [ ] **Step 4: Lint file**

Run: `pnpm lint`
Expected: 0 error.

---

### Task 4: Riwayat + tombol kembali public

**Files:**
- Modify: `features/apar-management/ui/inspection-history-tab.tsx:17-24`
- Modify: `features/apar-management/ui/apar-public-client.tsx:1-62`
- Test: manual — riwayat tampil PSI; halaman `/apar/01.01.01` tampil tombol kembali.

**Interfaces:**
- Consumes: `event.pressurePsi` dari Task 2; `router` existing di public client.
- Produces: tampilan saja, tidak ada interface baru.

- [ ] **Step 1: formatWeights tambah PSI**

Ubah fungsi menjadi:

```ts
function formatWeights(event: AparEvent): string | null {
  if (event.type !== "inspection") return null
  const parts: string[] = []
  if (event.emptyWeightKg != null) parts.push(`Kosong ${event.emptyWeightKg.toFixed(2)} kg`)
  if (event.netWeightKg != null) parts.push(`Netto ${event.netWeightKg.toFixed(2)} kg`)
  if (event.grossWeightKg != null) parts.push(`Brutto ${event.grossWeightKg.toFixed(2)} kg`)
  if (event.pressurePsi != null) parts.push(`${event.pressurePsi} PSI`)
  return parts.length ? parts.join(" · ") : null
}
```

- [ ] **Step 2: Import ArrowLeft di public client**

Ubah baris 4:

```tsx
import { ArrowLeft, CalendarCheck, MapPin, ScanLine, TriangleAlert } from "lucide-react"
```

- [ ] **Step 3: Tombol kembali di atas label**

Sisip sebagai anak pertama `<div className="space-y-4">` (baris 61), sebelum `<p ...>APAR Management</p>` (baris 62):

```tsx
        <Button variant="ghost" size="sm" className="w-fit" onClick={() => router.push("/projects/apar-management")}><ArrowLeft className="mr-2 h-4 w-4" />Kembali ke UPA APAR Management</Button>
```

- [ ] **Step 4: Lint + typecheck**

Run: `pnpm lint && npx tsc --noEmit`
Expected: 0 error keduanya.

---

### Task 5: Verifikasi penuh

**Files:** tidak ada perubahan, hanya verifikasi.

- [ ] **Step 1: Lint**

Run: `pnpm lint`
Expected: exit 0.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 3: Unit test rules**

Run: `npx --yes tsx --test features/apar-management/model/apar-rules.test.ts`
Expected: pass 12, fail 0.

- [ ] **Step 4: Build (tambah tombol = ubah route public)**

Run: `pnpm build`
Expected: `✓ Compiled successfully`, `19/19 static pages`.

## Self-Review

1. **Spec coverage:** 4.1→Task 1, 4.2→Task 2, 4.3→Task 3, 4.4→Task 4 step 1, 4.5→Task 4 step 2-3, testing §6→Task 5. Tidak ada gap.
2. **Placeholder scan:** tidak ada TBD/TODO/"mirip Task N" — semua kode lengkap per step.
3. **Type consistency:** `pressurePsi?: number` (form output) → `?? null` → `pressurePsi?: number | null` (event) → `parts.push` hanya bila `!= null`. Nama sama di semua task. `router.push("/projects/apar-management")` cocok dengan dispatcher `projects/[id]/page.tsx:137`.
