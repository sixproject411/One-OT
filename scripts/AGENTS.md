# AGENTS.md: Scripts Subtree Agent Guide

**Scope:** Panduan ini berlaku untuk semua kerja di `scripts/` subtree. Atur otomasi lokal, migrasi, analisis, dan tool Python. Duplikasi aturan root tidak ditulis ulang di sini.

> **Lihat `../AGENTS.md` di root untuk verifikasi `pnpm lint` `npx tsc --noEmit` `pnpm build` dan larangan deploy.**
> **Lihat `README.md` di folder ini untuk peta entry point dan CLI.**
> **Lihat `python/AGENTS.md` untuk aturan venv Python yang detail.**

---

## Peta Direktori

| Path | Isi | Sifat |
|------|-----|-------|
| `migrate-projects.ts` `migrate-production-flow-monthly.ts` `migrate-daily-report-draft.ts` `seed-quick-attendance.ts` | Migrasi Firestore via Client SDK | destruktif kecuali `seed-quick-attendance` |
| `check-pva-cluster.ts` `delete-item-mappings.ts` | Cek cluster dan hapus mapping | cek aman, hapus destruktif |
| `analyze/` 14 file `analyze-*.ts` | Validator preset dan sanitasi | aman read-only |
| `excel-data/` `gla/` `hiradc/` | Drop mentah xlsx | data only, jangan edit untuk produksi |
| `mpp/` `gen_rekap_*.py` + `01_JANUARI` .. `07_JULI` | Rekap MPP Python | tulis `Rekap_*.xlsx` lokal |
| `oee-sync/` `downtime-sync.ts` `audit-sync.ts` `index.ts` `lib/` | Sync downtime ke otlink.ot.id | dry-run aman, live destruktif portal |
| `python/` `sanitizer/` `bsbb/` `bsbk/` `lhp/` `gmail-tools/` `venv/` | Sanitizer dan konsolidasi | tulis `output/` lokal |

---

## Batasan Direktori

- **Migrasi root** `migrate-*.ts` `seed-quick-attendance.ts`: Boleh edit logic migrasi. Jangan ubah path `.env` loader tanpa cek `readFileSync` di file tersebut. Jangan hardcode `projectId`.
- **Analyze** `analyze/`: Aman tambah validator baru. Semua run via `pnpm tsx scripts/analyze/<name>.ts`, tidak tulis Firestore.
- **Data drop** `excel-data/` `gla/` `hiradc/`: Jangan commit output olahan ke folder ini. Sanitasi dulu lewat `python/sanitizer`, output ke `python/*/output/`.
- **MPP** `mpp/`: Edit `gen_rekap_*.py` aman. Baca `mpp/README.md` untuk filter Regu dan format output sebelum ubah logic.
- **OEE Sync** `oee-sync/`: Edit mapping di `config/category-mapping.ts` dan resolver di `lib/` aman. Live sync butuh `OEE_PORTAL_NIK` dan `OEE_PORTAL_PASSWORD` di `.env.local` dan Playwright `chromium`.
- **Python** `python/`: Ikut `python/AGENTS.md`. `venv/` `.venv/` `__pycache__/` `output/` READ-ONLY untuk agent, jangan commit. `sanitizer/` `bsbb/` `bsbk/` `lhp/` boleh edit config dan script.
- **Web boundary**: Jangan import `scripts/` ke `app/` atau `features/` atau `lib/`. Script jalan terpisah dari build web.

---

## Aturan Aman vs Destruktif

**Aman (boleh jalan tanpa izin khusus):**

- `pnpm seed:quick-attendance` merge `writeBatch` `merge:true`
- `pnpm tsx scripts/check-pva-cluster.ts`
- `pnpm tsx scripts/analyze/*.ts`
- `pnpm tsx scripts/oee-sync/index.ts` `audit-sync.ts` `downtime-sync.ts --dry-run`
- `scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py --input ... --outdir ...`
- `python3 scripts/mpp/gen_rekap_*.py` `scripts/python/bsbb/consolidate_bsbb.py` `scripts/python/bsbk/consolidate_bsbk.py` `scripts/python/lhp/extract_input_fg_minimal.py`
- `scripts/python/gmail-tools/gmail_tool.py auth/status/search` read-only

**Destruktif (tanya dulu, dry-run dulu):**

- `pnpm migrate:projects` hapus semua doc `projects` lalu buat ulang 4 via `seedProjectsReplace`
- `pnpm migrate:production-flow-monthly --force` timpa doc target yang sudah ada
- `pnpm tsx scripts/migrate-daily-report-draft.ts` tanpa `--dry-run` hapus doc `latest`
- `pnpm tsx scripts/delete-item-mappings.ts` tanpa `--dry-run` hapus semua mapping batch 450
- `pnpm tsx scripts/oee-sync/downtime-sync.ts` tanpa `--dry-run` tulis portal `https://otlink.ot.id` real
- Apa pun yang tulis Firestore prod atau portal eksternal

Jeda 3 detik di `delete-item-mappings.ts` kasih waktu batal dengan Ctrl+C jika kamu salah target project.

---

## Setup dan Run

### Migrasi

```bash
pnpm migrate:projects
pnpm migrate:production-flow-monthly --project=quick-attendance
pnpm migrate:production-flow-monthly --force
pnpm tsx scripts/migrate-daily-report-draft.ts --dry-run
pnpm tsx scripts/migrate-daily-report-draft.ts --project=biscuit-counter
pnpm seed:quick-attendance
```

Semua migrasi load `.env` dan `.env.local` via `readFileSync`, singleton `getApps() ? getApp() : initializeApp()`.

### Analyze

```bash
pnpm tsx scripts/analyze/analyze-input-files.ts
pnpm tsx scripts/analyze/analyze-bp-rekap-bs-match.ts
pnpm tsx scripts/analyze/analyze-item-mappings.ts
```

### MPP

```bash
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_mpp.py
python3 scripts/mpp/gen_rekap_selisih.py
```

Baca `mpp/README.md` untuk arti filter `Regu X` `Rg X` `Bulanan` `Makloon`.

### OEE Sync

```bash
npx playwright install chromium
pnpm tsx scripts/oee-sync/index.ts
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-01 --date-to 2026-05-31
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-01
```

### Python Sanitizer

```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "scripts/python/sanitizer/output" \
  --sheets "PERSHIFT,PERIODICALLY" --verbose

scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "scripts/python/sanitizer/input" \
  --outdir "scripts/python/sanitizer/output"
```

Jangan pakai `python` atau `python3` system, pakai `scripts/python/venv/bin/python`.

---

## Kapan Baca Apa

| Tugas | Baca dulu |
|-------|-----------|
| Migrasi projects atau monthly | `README.md` tabel Entry Point dan `lib/firebase/seed-projects.ts` |
| Seed attendance | `lib/firebase/seed-quick-attendance.ts` dan `README.md` |
| Validasi preset baru | `analyze/README` belum ada, baca `features/production-flow/model/presets/` dan contoh `analyze-bp-rekap-bs-match.ts` |
| Rekap MPP | `mpp/README.md` |
| Sync downtime | `oee-sync/README.md` `oee-sync/config/category-mapping.ts` |
| Sanitasi Excel | `python/sanitizer/README.md` `python/AGENTS.md` |
| Konsolidasi BSBB BSBK LHP | `python/bsbb/` `bsbk/` `lhp/` output lokal, cek `period-map.json` jika ada |

---

## Ringkasan Pitfall

- **JANGAN jalankan migrasi destruktif tanpa `--dry-run` jika opsi tersedia.**
- **JANGAN tulis portal live `oee-sync` tanpa dry-run bersih.**
- **JANGAN edit `venv/` `.venv/` `__pycache__/` `output/`.**
- **JANGAN import `scripts/` ke web app.**
- **JANGAN commit `.env` `.env.local` atau `credentials.json` `token.json` gmail-tools.**
- **JANGAN hardcode path absolut workspace, pakai `process.cwd()` atau relatif.**

---

## Working Agreement

- **Selalu**: Jalankan `--dry-run` dulu untuk migrasi dan oee-sync. Cek `README.md` sebelum tambah script baru, tambah baris di tabel Entry Point jika kamu tambah file.
- **Tanya dulu**: Ubah mapping kategori 4 level `oee-sync/config/category-mapping.ts`, ubah filter Regu `mpp/`, tambah dataset baru di `migrate-production-flow-monthly.ts`, hapus mapping massal.
- **Jangan**: Edit vendored `python/venv`, commit output mentah ke `excel-data/` `gla/` `hiradc/`, bypass Playwright install sebelum sync.

