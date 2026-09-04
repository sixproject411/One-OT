# APAR Tekanan Tabung PSI + Tombol Kembali Public — Design Spec

Tanggal: 2026-09-04
Status: Approved user (4 bagian)

## 1. Latar

- Inspeksi APAR sekarang catat berat (brutto input → netto derived) tapi tidak catat angka tekanan manometer.
- Checklist `pressureGauge` ("Manometer tekanan", `model/constants.ts:4,17`) hanya radio `OK/N.OK`, penentu hasil + temuan. Tidak ada field angka.
- Halaman public `/apar/[aparId]` (`app/apar/[aparId]/page.tsx:7-14`, `projectId="apar-management"` hardcode) tidak ada tombol kembali ke dashboard project.

## 2. Keputusan user (final)

1. Satuan: **PSI** (bukan bar).
2. Sifat: **opsional** — boleh kosong (CO2 tidak ada manometer, cek berat saja).
3. **Tanpa range hijau / tanpa validasi OK otomatis** — OK/N.OK tetap dari checklist manual.
4. Tekanan **beda & independen** dari checklist — tidak saling validasi, tidak auto-isi.
5. Tambahan: tombol **Kembali ke UPA APAR Management** di halaman public.

## 3. Riset

- Exa: dry chemical green 100–175 PSI, operasi ~195 PSI @70°F, fail <100/>190. Tidak dipakai sebagai validasi (keputusan user), hanya referensi placeholder.
- Context7 Zod: `z.coerce.number` mengubah `""` → `0` (`Number("")`). Field opsional dari `Input type=number` HARUS `z.preprocess(v => v===""||v==null ? undefined : v, ...)` lalu `.optional()`, kalau tidak kosong fail `min`.
- Pola existing ditiru: `grossWeightKg: weightKg(150)` (`schema.ts:56`), `Input type=number step onChange=e=>field.onChange(e.target.value)` (`inspection-form.tsx:99`), simpan di event saja tanpa update asset (`events-firestore.ts:94-110`), tampil di riwayat via `formatWeights` (`inspection-history-tab.tsx:17-24`).

## 4. Desain

### 4.1 Schema — `model/schema.ts`

- Tambah helper `pressurePsi`:
  ```ts
  const emptyToUndefined = (v: unknown) => (v === "" || v == null ? undefined : v)
  pressurePsi: z.preprocess(emptyToUndefined, z.coerce.number({ invalid_type_error: "Tekanan wajib angka" }).min(1, "Minimal 1 PSI").max(1000, "Maksimal 1000 PSI").int("PSI bulat").optional())
  ```
- Masuk `inspectionFormSchema` sebagai `pressurePsi` opsional. Kosong → `undefined` → lolos. `0`, `abc`, `>1000`, desimal → fail dengan pesan Indonesia.
- Tidak ubah `checklistSchema`, tidak ubah `superRefine` N.OK.

### 4.2 Data — `model/types.ts` + `data/events-firestore.ts`

- `AparEvent` tambah `pressurePsi?: number | null`.
- `submitAparInspection`: `const pressurePsi = values.pressurePsi ?? null`, simpan di `transaction.set(event, {..., pressurePsi})`.
- Tanpa validasi range bisnis, tanpa update asset (`lastPressure` TIDAK ada — YAGNI), tanpa backfill data lama (event lama = field absent → tampil tanpa PSI).

### 4.3 UI inspeksi — `ui/inspection-form.tsx`

- `defaultValues` + `reset` tambah `pressurePsi: "" as unknown as number`.
- 1 `FormField name="pressurePsi"` di bawah grid brutto/netto (full-width): label `Tekanan Tabung (PSI, opsional)`, `Input type=number inputMode=numeric step=1 min=1 max=1000 placeholder=150`, `FormMessage` standar.
- Tidak ada `useWatch` derived, tidak ada banner, tidak sentuh radio checklist.

### 4.4 Riwayat — `ui/inspection-history-tab.tsx`

- `formatWeights` tambah `if (event.pressurePsi != null) parts.push(...)` → format `· 150 PSI` (tanpa desimal). Absent/null → tidak tampil.

### 4.5 Tombol kembali — `ui/apar-public-client.tsx`

- Posisi: atas `main` (`60-62`), di atas label `APAR Management`.
- Komponen: `Button variant=ghost size=sm` + ikon `ArrowLeft` (`lucide-react`) + teks `Kembali ke UPA APAR Management`, `onClick={() => router.push("/projects/apar-management")}`.
- `router` sudah ada (`useRouter:32`). Tidak tambah prop. Akses ditangani `ProjectAccessRoute` di dashboard (`projects/[id]/page.tsx:137-146` render `AparManagementDashboard`).

## 5. Non-goals

- Tanpa auto-derive checklist dari PSI, tanpa warning hijau/kuning/merah, tanpa grafik tren, tanpa `lastPressure` di asset, tanpa migrasi backfill.

## 6. Testing

- Schema: kosong lolos, `150` lolos, `""` lolos, `0`/`abc`/`150.5`/`2000` fail.
- Integrasi: inspeksi dengan PSI simpan event `pressurePsi`, tanpa PSI simpan `null`, riwayat tampil `· 150 PSI`.
- Public: tombol kembali ada, klik ke `/projects/apar-management`.
- Regression: `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, `tsx --test apar-rules`.

## 7. Self-review

- Placeholder: tidak ada TBD/TODO.
- Konsistensi: opsional di schema + `?? null` di data + absent-tolerant di riwayat — konsisten.
- Scope: satu plan (5 file + 2 test), tidak melebar ke tren/grafik.
- Ambiguitas: "PSI bulat" = `.int()`; kosong = `undefined` di form, `null` di Firestore — eksplisit.
