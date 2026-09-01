# OEE Sync - Downtime Entry Automation

Automate downtime entries to the OEE Portal (otlink.ot.id). The scripts enrich Excel downtime data with OEE Entry data (Team, Item and Product) and a 4-level category mapping.

## Structure

```
scripts/oee-sync/
├── downtime-sync.ts              # Main CLI script (sync + dry run)
├── audit-sync.ts                 # Audit mode (compare CSV vs portal)
├── index.ts                      # Test entry point (mapping config)
├── config/
│   └── category-mapping.ts       # Keyword to 4-level category mapping table
└── lib/
    ├── oee-portal-client.ts      # Playwright browser automation
    ├── form-filler.ts            # Enrichment + portal entry conversion
    ├── category-mapper.ts        # Keyword matching to category path
    ├── regu-resolver.ts          # G/H/I to 1/2/3 lookup from OEE Entry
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

### 3. Configure credentials

Create `.env.local` at the project root when you do not have one yet:

```env
OEE_PORTAL_NIK=922002683
OEE_PORTAL_PASSWORD=28021997
```

You may also set credentials through environment variables when you run scripts.

## Usage

### Step 1: Test mapping configuration

Verify all mappings (Team, Product, Category) before you sync:

```bash
pnpm tsx scripts/oee-sync/index.ts
```

The command prints:
- Category mapping table (all keyword rules)
- Team lookup test (G/H/I to 1/2/3)
- Product lookup test
- Sample downtime mapping results

### Step 2: Dry run (preview only)

Preview entries that sync would submit. This step sends no data to the portal:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run
```

Custom date range:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-07 --date-to 2026-05-14
```

Filter specific lines:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --lines 20,23
```

### Step 3: Audit (compare CSV vs portal)

Audit compares CSV source of truth against data already on the OT Link portal. It does not submit or change data.

```bash
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-14
```

Filter lines:

```bash
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-13 --lines 23
```

Export results to JSON:

```bash
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-01 --date-to 2026-05-16 --output audit-result.json
```

Audit reports:
- **MATCH** - CSV and portal match exactly (description, duration, item, DT count)
- **MISMATCH** - entry exists on both sides with differences (duration, item, etc.)
- **MISSING_IN_PORTAL** - entry exists in CSV but not on portal
- **EXTRA_IN_PORTAL** - entry exists on portal but not in CSV

### Step 4: Live sync (submit to OEE Portal)

After you verify the dry run, run live sync:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-14
```

Filter lines:

```bash
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-13 --date-to 2026-05-14 --lines 23
```

## CLI Arguments

### downtime-sync.ts

| Argument | Description | Default |
|----------|-------------|---------|
| `--date-from` | Start date (YYYY-MM-DD) | `2026-05-01` |
| `--date-to` | End date (YYYY-MM-DD) | `2026-05-14` |
| `--lines` | Comma-separated line numbers | all lines |
| `--dry-run` | Preview only, no submit | - |

### audit-sync.ts

| Argument | Description | Default |
|----------|-------------|---------|
| `--date-from` | Start date (YYYY-MM-DD) | `2026-05-01` |
| `--date-to` | End date (YYYY-MM-DD) | `2026-05-14` |
| `--lines` | Comma-separated line numbers | all lines |
| `--output` | Export results to JSON file | - |

## Quick Reference Commands

```bash
# Check all mapping configs
pnpm tsx scripts/oee-sync/index.ts

# Dry run all data (default: 01 to 14 May)
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run

# Dry run with custom range
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-07 --date-to 2026-05-14

# Dry run single line
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --lines 23

# Audit what exists and what is missing
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-14

# Audit single line + export to JSON
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-13 --date-to 2026-05-13 --lines 23 --output audit.json

# Live sync all data
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-14

# Live sync 1 to 2 lines (testing)
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-13 --date-to 2026-05-13 --lines 23
```

## Recommended Workflow

```
1. Test mapping   ->  pnpm tsx scripts/oee-sync/index.ts
2. Dry run        ->  pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run
3. Pre-sync audit ->  pnpm tsx scripts/oee-sync/audit-sync.ts --date-from ... --date-to ...
4. Live sync      ->  pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from ... --date-to ...
5. Post-sync audit->  pnpm tsx scripts/oee-sync/audit-sync.ts --date-from ... --date-to ...
```

## Data Flow

```
OEE Entry CSV  ->  Team Lookup (G/H/I to 1/2/3)
                   Product Lookup (Item No + Description)
                   forward-fill when Item is None, look at next shift or day

Downtime Data  ->  Category Mapper (description + stop cause to 4 levels)
                   keyword matching against category-mapping.ts

Enriched Entry ->  Playwright -> OEE Portal Form -> Submit
```

## Category Mapping

The mapping table lives in `config/category-mapping.ts`. Edit it to add or change keywords:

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

Keyword matching is **case-insensitive** and uses **first match wins**. The last entry with `keywords: []` serves as the fallback.

## OEE Entry Downtime Types (from CSV)

| Type | Category |
|------|----------|
| SET UP | Planned Downtime to Set Up |
| CHANGE OVER | Planned Downtime to Change Over |
| SHUT DOWN | Planned Downtime to Shutdown |
| Machine Downtime | UnPlanned Downtime to Machine Breakdown (masukOee: false) |
| Production Downtime | UnPlanned Downtime to Process Failure |
| Material Downtime | UnPlanned Downtime to Waiting to Material |
| Other Downtime | UnPlanned Downtime to Process Failure |

## Duplicate Detection

Live sync checks for existing portal entries before submit. It skips an entry when **all** conditions match:
- `dateKey` (date) matches
- `shift` matches
- `keterangan` (description) matches case-insensitively
- `durasi` (minutes) matches

## Midnight-Crossing Entries

Downtime on Shift 3 starts at 22:00, so entries that cross midnight add one day to `selesaiTanggal`:

| Duration | Start | End | selesaiTanggal |
|----------|-------|-----|----------------|
| 130 min | 22:00 | 00:10 | +1 day |
| 305 min | 22:00 | 03:05 | +1 day |
| 125 min | 22:00 | 00:05 | +1 day |

## Notes

- **Team** in OEE Entry uses letters (G/H/I), the OEE Portal uses numbers (1/2/3)
- **Item and Product** in OEE Entry may be "None" when no production ran, so the resolver forward-fills from the next shift or day
- When no product remains after forward-fill the entry gets skipped
- OEE Portal uses ASP.NET WebForms with cascading dropdowns (`__doPostBack`), so each select triggers a page reload
- The browser runs **headful** (not headless) so you see the process
- After submit the script waits for the confirmation dialog and returns to the list page
