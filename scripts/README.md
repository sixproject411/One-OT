# scripts/

Otomasi lokal untuk migrasi Firestore, validasi preset Excel, rekap MPP, sync OEE Portal, dan sanitizer Python. Script di sini tidak ikut build Next.js. Kamu jalankan manual dari terminal dengan `pnpm` atau `tsx` atau `venv python`.

Web baca hasil migrasi dan upload, script siapkan datanya sebelum masuk Firestore.

---

## Struktur

```
scripts/
├── README.md                          # file ini: peta root
├── AGENTS.md                          # batasan agent subtree
├── migrate-projects.ts                # seed 4 project (destruktif)
├── migrate-production-flow-monthly.ts # latest -> monthKey (9 dataset)
├── migrate-daily-report-draft.ts      # draft latest -> monthKey
├── seed-quick-attendance.ts           # seed master attendance (merge aman)
├── check-pva-cluster.ts               # cek builder PVA vs fixture (read-only)
├── delete-item-mappings.ts            # hapus mapping by line (destruktif)
├── analyze/                           # 14 validator ad-hoc (read-only)
├── excel-data/                        # drop mentah 4 xlsx bulanan
├── gla/                               # GLA Pandaan Jun-Aug 2026
├── hiradc/                            # HIRADC Teknik R0
├── mpp/                               # Python rekap MPP + HKHT/HL per bulan + README.md
├── oee-sync/                          # TS sync downtime ke otlink.ot.id + README.md
└── python/                            # sanitizer + bsbb/b sbk/lhp + gmail-tools + AGENTS.md
```

Subfolder yang sudah punya README detail: `mpp/README.md` 208 baris, `oee-sync/README.md` 249 baris, `python/sanitizer/README.md` 166 baris, `python/gmail-tools/README.md` 119 baris, `python/AGENTS.md`. Baca file itu sebelum jalankan tool di subfolder.

---

## Prasyarat

1. Pasang dependency root `pnpm install`.
2. Isi `.env.local` dengan `NEXT_PUBLIC_FIREBASE_*` untuk migrasi `lib/firebase/config.ts:6`. Tambah `OEE_PORTAL_NIK` dan `OEE_PORTAL_PASSWORD` hanya jika kamu pakai `oee-sync` live.
3. Untuk Python gunakan `scripts/python/venv/bin/python`. Jangan pakai python system atau install global.

---

## Entry Point

### Migrasi dan Seed (Firestore)

| Script | Tujuan | Sifat | CLI |
|--------|--------|-------|-----|
| `migrate-projects.ts` | Hapus semua `projects`, buat ulang 4 seed `lib/firebase/seed-projects.ts:10` | destruktif | `pnpm migrate:projects` |
| `migrate-production-flow-monthly.ts` | Salin 9 dataset `latest` ke `YYYY-MM` per project | aman skip jika target ada, tulis jika `--force` | `pnpm migrate:production-flow-monthly [--project=<id>] [--force]` |
| `migrate-daily-report-draft.ts` | Salin draft `latest` ke `monthKey` lalu hapus `latest` | destruktif `latest` hilang | `pnpm tsx scripts/migrate-daily-report-draft.ts [--project=<id>] [--dry-run]` |
| `seed-quick-attendance.ts` | Seed 7 koleksi master `quick-attendance` 9 line 3 regu 11 status `lib/firebase/seed-quick-attendance.ts` | merge aman idempotent | `pnpm seed:quick-attendance` |
| `delete-item-mappings.ts` | Hapus semua `productionFlowItemMappingsByLine` batch 450 | destruktif, jeda 3 detik sebelum eksekusi | `pnpm tsx scripts/delete-item-mappings.ts [--project=<id>] [--dry-run]` |
| `check-pva-cluster.ts` | Bandingkan `buildPlanVsActualClusterAoa` dengan fixture `features/production-flow/output/mapping-group-cluster-2026-04.json` | read-only exit 0/1/2 | `pnpm tsx scripts/check-pva-cluster.ts` |

Dataset `production-flow-monthly` yang dimigrasi: `productionFlowRpWafer`, `RpWaferAwal`, `LhpInputFg`, `EepePershiftMonthly`, `EepeManualMonthly`, `BpRekapBs`, `RpWaferItems`, `RpWaferAwalItems`, `LhpInputFgItems`.

Jalankan `--dry-run` dulu untuk `daily-report-draft` dan `delete-item-mappings`. Migrasi `projects` tidak punya dry-run, konfirmasi manual sebelum enter.

### Analyze (Validasi Preset)

14 script read-only di `analyze/`. Kamu jalankan dengan `pnpm tsx scripts/analyze/<name>.ts`. Tidak tulis Firestore.

| Script | Cek apa |
|--------|---------|
| `analyze-input-files.ts` | Scan `features/production-flow/input/*.xlsx` range dan 5 baris pertama |
| `analyze-bp-rekap-bs-match.ts` | `bp-rekap-bs` auto vs custom weekMode |
| `analyze-downtime-match.ts` | Cocok downtime harian vs OEE |
| `analyze-lhp-match.ts` `analyze-lhp-raw-match.ts` | `extractInputFgRows` dan `isLhpInputFgWorkbook` |
| `analyze-oee-entry-match.ts` `analyze-oee-report-match.ts` | Entry dan report OEE vs sanitized CSV |
| `analyze-rp-awal-match.ts` `analyze-rp-update-match.ts` | RP Awal dan Update vs ekstrak |
| `analyze-entry-sanitization.ts` `2` `3` `analyze-entry-file.ts` | `data_only`, hidden row/col, `#REF!` jadi blank, drop baris kosong |
| `analyze-item-mappings.ts` | Cluster `ItemMappingByLine` dan `ItemMappingCluster` |

Gunakan hasil analyze untuk debug `features/production-flow/model/presets/` dan `features/production-flow/data/` sebelum ganti logic produksi.

### MPP (Python)

`mpp/README.md` adalah sumber utama. Ringkas:

- Input per bulan `HKHT.xlsx` dan `HL.xlsx` plus `MPP *.xlsx` di `01_JANUARI` sampai `07_JULI`.
- Output `Rekap_Harian_*.xlsx`, `Rekap_MPP_*.xlsx`, `Rekap_Selisih_*.xlsx` tulis lokal saja.

```bash
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_mpp.py
python3 scripts/mpp/gen_rekap_selisih.py
```

Filter rekap harian ikut 3 aturan AND: Work Group mengandung `Regu X` atau `Rg X`, bukan `Bulanan` atau `Ka Shift Makloon`, Attendance code dan Job Title sesuai daftar di `mpp/README.md`.

### OEE Sync (Playwright)

`oee-sync/README.md` adalah sumber utama. Ringkas:

```
oee-sync/
├── downtime-sync.ts       # sync utama (--dry-run vs live)
├── audit-sync.ts          # audit MATCH/MISMATCH/MISSING/EXTRA
├── index.ts               # test mapping tanpa browser
├── config/category-mapping.ts
└── lib/                   # portal-client, form-filler, category-mapper, regu/product-resolver
```

Setup sekali:

```bash
pnpm install
npx playwright install chromium
# isi .env.local OEE_PORTAL_NIK dan OEE_PORTAL_PASSWORD
```

Alur aman:

```bash
pnpm tsx scripts/oee-sync/index.ts                    # cek mapping G->1 H->3 I->2 dan kategori 4 level
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run  # preview tanpa tulis portal
pnpm tsx scripts/oee-sync/audit-sync.ts               # banding CSV vs portal
# baru live jika dry-run bersih
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-31
```

Live sync tulis ke `https://otlink.ot.id` real portal. Selalu dry-run dulu.

### Python (Sanitizer dan Konsolidasi)

`scripts/python/AGENTS.md` atur batasan venv. Ringkas:

| Tool | Entry | Output |
|------|-------|--------|
| Sanitizer | `sanitizer/sanitize_excel.py` via `scripts/python/venv/bin/python` | `<outdir>/<name>.sanitized.xlsx` + `<outdir>/<name>.csv/<sheet>.csv` + `report.json` |
| BSBB | `bsbb/consolidate_bsbb.py` | `output/consolidate_bsbb.xlsx` 15 metrik kalender mingguan |
| BSBK | `bsbk/consolidate_bsbk.py` | `output/consolidate_bsbk.xlsx` REKAP_BS Line09 18-24 |
| LHP | `lhp/extract_input_fg_minimal.py` | `output/input-fg-minimal.csv` Tgl/Line/Item/Actual |
| Gmail | `gmail-tools/gmail_tool.py` | read-only `auth/status/labels/search/read/download` |

Contoh sanitizer:

```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "scripts/python/sanitizer/output" \
  --sheets "PERSHIFT,PERIODICALLY" --verbose
```

Sanitizer ambil `data_only=True`, buang hidden row/col, ganti `#REF!` jadi blank, drop baris kosong. Lihat `sanitizer/README.md` untuk flag `--sheets` `--row-empty-streak-stop` `--row-buffer` `--debug-cells`.

---

## Data Folder (Drop Mentah)

`excel-data/` 4 xlsx bulanan, `gla/` 3 xlsx Juni-Agustus 2026, `hiradc/` 1 xlsx HIRADC R0 adalah file drop mentah. Jangan edit langsung di sini untuk produksi, sanitasi dulu lewat `python/sanitizer`. Jangan commit output yang masih mentah tanpa sanitize.

---

## Sifat Aman vs Destruktif

| Aman (read-only atau merge) | Destruktif (tanya dulu) |
|-----------------------------|-------------------------|
| `seed-quick-attendance` merge | `migrate-projects` hapus semua projects |
| `check-pva-cluster` | `migrate-production-flow-monthly --force` timpa target |
| `analyze/*` 14 script | `migrate-daily-report-draft` hapus `latest` |
| `oee-sync/index` `audit-sync` `downtime-sync --dry-run` | `delete-item-mappings` hapus semua mapping |
| `python/*` tulis `output/` lokal saja | `oee-sync downtime-sync` live tulis portal eksternal |

Jika kamu ragu, jalankan `--dry-run` atau cek `AGENTS.md` di folder ini.

---

## Verifikasi

Setelah ubah TypeScript:

```bash
pnpm lint
npx tsc --noEmit
```

Python tidak ada test runner global. Tool `gmail-tools` punya `tests/` 4 pytest, sanitizer validasi lewat `analyze/*`.

---

## Batasan

- Jangan import `scripts/` ke web app. Script dan app build terpisah.
- Jangan commit `venv/` `.venv/` `__pycache__/` `output/` `dist/` atau hasil sanitizer yang belum perlu.
- Jangan hardcode path absolut workspace di script, pakai `path.join(process.cwd(), ...)` atau relatif.

---

## Dokumen Terkait

- `scripts/python/AGENTS.md` batasan venv dan sanitizer
- `scripts/mpp/README.md` filter MPP dan format output
- `scripts/oee-sync/README.md` alur sync dan mapping kategori
- `scripts/python/sanitizer/README.md` flag sanitizer lengkap
- `AGENTS.md` root untuk verifikasi dan larangan deploy
- `features/production-flow/` 278 file domain utama yang pakai hasil script

---

## Kontak

Engineering (Project/RnD), PT Ultra Prima Abadi, Pandaan. Untuk migrasi destruktif, koordinasi dengan admin Firestore dulu.
