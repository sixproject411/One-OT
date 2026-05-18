# OEE Sync — Downtime Entry Automation

Script untuk otomatisasi entry downtime ke OEE Portal (otlink.ot.id). Meng-enrich data downtime dari Excel dengan data OEE Entry (Regu, Item/Produk) dan mapping kategori 4-level.

## Structure

```
scripts/oee-sync/
├── downtime-sync.ts              # Main CLI script (sync + dry run)
├── audit-sync.ts                 # Audit mode (compare CSV vs portal)
├── index.ts                      # Test entry point (mapping config)
├── config/
│   └── category-mapping.ts       # Keyword → 4-level category mapping table
└── lib/
    ├── oee-portal-client.ts      # Playwright browser automation
    ├── form-filler.ts            # Enrichment + portal entry conversion
    ├── category-mapper.ts        # Keyword matching → category path
    ├── regu-resolver.ts          # G/H/I → 1/2/3 lookup from OEE Entry
    └── product-resolver.ts       # Product lookup with forward-fill logic
```

## Setup

### 1. Install dependencies

```bash
pnpm install
```

### 2. Install Playwright browser

```bash
npx playwright install chromium
npx playwright install-deps chromium
```

### 3. Setup credentials

Buat file `.env.local` di root project (jika belum ada):

```env
OEE_PORTAL_NIK=922002683
OEE_PORTAL_PASSWORD=28021997
```

Atau set via environment variable saat menjalankan script.

## Usage

### Step 1: Test mapping configuration

Pastikan semua mapping (Regu, Product, Category) sudah benar sebelum sync:

```bash
pnpm tsx scripts/oee-sync/index.ts
```

Menampilkan:
- Category mapping table (semua keyword rules)
- Regu lookup test (G/H/I → 1/2/3)
- Product lookup test
- Sample downtime mapping results

### Step 2: Dry run (preview only)

Preview semua entry yang akan disubmit — **tidak ada data yang dikirim ke portal**:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run
```

Dengan date range custom:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-07 --date-to 2026-05-14
```

Filter line tertentu saja:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --lines 20,23
```

### Step 3: Audit (compare CSV vs portal)

Audit mode membandingkan data CSV (sumber kebenaran) dengan data yang sudah ada di portal OT Link. **Tidak ada data yang disubmit atau diubah.**

```bash
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-14
```

Filter line tertentu:

```bash
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-13 --lines 23
```

Export hasil ke JSON untuk analisis lebih lanjut:

```bash
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-01 --date-to 2026-05-16 --output audit-result.json
```

Audit mendeteksi:
- **MATCH** — data CSV dan portal sama persis (keterangan, durasi, item, termasuk hitungan DT)
- **MISMATCH** — entry ada di kedua sisi tapi ada perbedaan (durasi beda, item beda, dll)
- **MISSING_IN_PORTAL** — entry ada di CSV tapi belum ada di portal
- **EXTRA_IN_PORTAL** — entry ada di portal tapi tidak ada di CSV

### Step 4: Live sync (submit ke OEE Portal)

Setelah dry run diverifikasi, jalankan live sync:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-14
```

Filter line tertentu:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-13 --date-to 2026-05-14 --lines 23
```

## CLI Arguments

### downtime-sync.ts

| Argument | Description | Default |
|----------|-------------|---------|
| `--date-from` | Start date (YYYY-MM-DD) | `2026-05-01` |
| `--date-to` | End date (YYYY-MM-DD) | `2026-05-14` |
| `--lines` | Comma-separated line numbers | semua line |
| `--dry-run` | Preview only, no submit | — |

### audit-sync.ts

| Argument | Description | Default |
|----------|-------------|---------|
| `--date-from` | Start date (YYYY-MM-DD) | `2026-05-01` |
| `--date-to` | End date (YYYY-MM-DD) | `2026-05-14` |
| `--lines` | Comma-separated line numbers | semua line |
| `--output` | Export results to JSON file | — |

## Quick Reference Commands

```bash
# Cek semua mapping config
pnpm tsx scripts/oee-sync/index.ts

# Dry run semua data (default: 01-14 Mei)
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run

# Dry run dengan range custom
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-07 --date-to 2026-05-14

# Dry run 1 line saja
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --lines 23

# Audit — cek apa yang sudah ada, apa yang kurang
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-14

# Audit 1 line + export ke JSON
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-13 --lines 23 --output audit.json

# Live sync semua data
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-14

# Live sync 1-2 line saja (testing)
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-13 --date-to 2026-05-13 --lines 23
```

## Recommended Workflow

```
1. Test mapping  →  pnpm tsx scripts/oee-sync/index.ts
2. Dry run       →  pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run
3. Pre-sync audit→  pnpm tsx scripts/oee-sync/audit-sync.ts --date-from ... --date-to ...
4. Live sync     →  pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from ... --date-to ...
5. Post-sync audit→ pnpm tsx scripts/oee-sync/audit-sync.ts --date-from ... --date-to ...
```

## Data Flow

```
OEE Entry CSV ──→ Regu Lookup (G/H/I → 1/2/3)
                  Product Lookup (Item No + Description)
                  └── forward-fill: if Item=None, look at next shift/day

Downtime Data ──→ Category Mapper (keterangan + stopKarena → 4-level)
                  └── keyword matching against category-mapping.ts

Enriched Entry ──→ Playwright → OEE Portal Form → Submit
```

## Category Mapping

Mapping table ada di `config/category-mapping.ts`. Edit untuk menambah/mengubah keywords:

```typescript
{
  keywords: ["bahan baku", "tunggu bahan"],
  level0: "UnPlanned Downtime",
  level1: "Waiting",
  level2: "Material",
  level3: "Tunggu bahan Baku",
  masukOee: true,
}
```

Keyword matching: **case-insensitive**, **first match wins**. Entry terakhir dengan `keywords: []` adalah fallback default.

## OEE Entry Downtime Types (dari CSV)

| Type | Category |
|------|----------|
| SET UP | Planned Downtime → Set Up |
| CHANGE OVER | Planned Downtime → Change Over |
| SHUT DOWN | Planned Downtime → Shutdown |
| Machine Downtime | UnPlanned Downtime → Machine Breakdown (masukOee: false) |
| Production Downtime | UnPlanned Downtime → Process Failure |
| Material Downtime | UnPlanned Downtime → Waiting → Material |
| Other Downtime | UnPlanned Downtime → Process Failure |

## Duplicate Detection

Live sync otomatis mengecek entry yang sudah ada di portal sebelum submit. Entry dilewati jika **semua** kondisi berikut match:
- `dateKey` (tanggal) sama
- `shift` sama
- `keterangan` sama (case-insensitive)
- `durasi` (menit) sama

## Midnight-Crossing Entries

Downtime di Shift 3 (mulai 22:00) yang melewati tengah malam otomatis dihitung `selesaiTanggal` +1 hari:

| Durasi | Mulai | Selesai | selesaiTanggal |
|--------|-------|---------|----------------|
| 130 min | 22:00 | 00:10 | +1 hari |
| 305 min | 22:00 | 03:05 | +1 hari |
| 125 min | 22:00 | 00:05 | +1 hari |

## Notes

- **Regu** di OEE Entry disimpan sebagai huruf (G/H/I), di OEE Portal sebagai angka (1/2/3)
- **Item/Produk** di OEE Entry bisa "None" saat tidak ada produksi → forward-fill dari shift/hari berikutnya
- Jika tetap tidak ada produk → entry di-skip
- OEE Portal menggunakan ASP.NET WebForms dengan cascading dropdowns (`__doPostBack`) → setiap select butuh page reload
- Browser dijalankan **headful** (bukan headless) agar bisa dilihat prosesnya
- Setelah submit, script otomatis menunggu konfirmasi dialog dan kembali ke list page
