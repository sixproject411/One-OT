# OEE Sync — Downtime Entry Automation

Script untuk otomatisasi entry downtime ke OEE Portal (otlink.ot.id). Meng-enrich data downtime dari Excel dengan data OEE Entry (Regu, Item/Produk) dan mapping kategori 4-level.

## Structure

```
scripts/oee-sync/
├── downtime-sync.ts              # Main CLI script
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

### Test mapping configuration

```bash
pnpm tsx scripts/oee-sync/index.ts
```

Menampilkan:
- Category mapping table
- Regu lookup test (G/H/I → 1/2/3)
- Product lookup test
- Sample downtime mapping results

### Dry run (preview only, tidak submit ke portal)

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run
```

Dengan date range custom:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-07 --date-to 2026-05-14
```

### Live sync (submit ke OEE Portal)

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-14
```

## CLI Arguments

| Argument | Description | Default |
|----------|-------------|---------|
| `--date-from` | Start date (YYYY-MM-DD) | `2026-05-01` |
| `--date-to` | End date (YYYY-MM-DD) | `2026-05-14` |
| `--dry-run` | Preview only, no submit | — |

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
| Machine Downtime | UnPlanned Downtime → Process Failure |
| Production Downtime | UnPlanned Downtime → Process Failure |
| Material Downtime | UnPlanned Downtime → Waiting → Material |
| Other Downtime | UnPlanned Downtime → Process Failure |

## Notes

- **Regu** di OEE Entry disimpan sebagai huruf (G/H/I), di OEE Portal sebagai angka (1/2/3)
- **Item/Produk** di OEE Entry bisa "None" saat tidak ada produksi → forward-fill dari shift/hari berikutnya
- Jika tetap tidak ada produk → entry di-skip
- OEE Portal menggunakan ASP.NET WebForms dengan cascading dropdowns (`__doPostBack`) → setiap select butuh page reload
