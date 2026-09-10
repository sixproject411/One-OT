# APAR Serial Identity Design

## Goal

Make APAR serial number permanent identity. Make dotted location code mutable during relocation.

## Decisions

- Asset Firestore document ID equals `serialNumber`.
- Serial format is `WFPDN-(CO|PW|FB)-(001–999)`.
- Prefix is fixed. Category is derived from type: `CO2` to `CO`, `Powder` to `PW`, `Fireball` to `FB`.
- Number is a three-digit sequential value per category, starting at `001` and continuing through `999`. Form suggests next value and rejects a duplicate or a value not greater than current maximum.
- `projects/apar-management/serialMaximums/{CO|PW|FB}` stores `{ maximum: number }` as atomic sequence lock. Suggestions use maximum of matching asset document IDs and this counter; asset creation reads, validates, and updates counter in same transaction.
- `locationId` replaces `aparId` as a required `XX.XX.XX` location identifier. It may change during relocation.
- `currentArea` and `currentLocation` remain physical placement fields.
- Events and findings refer to assets through immutable `serialNumber`; their area, location, and `locationId` remain historical snapshots.
- QR and `/apar/[serialNumber]` resolve only serial number. Existing dotted-ID labels must be reprinted after migration.
- Existing 90 assets migrate in one idempotent copy/write/delete operation. Migration rewrites event and finding foreign keys before deleting old documents.
- Historical events retain their recorded location snapshots. No new location-history collection.

## Data Model

`AparAsset` fields:

```ts
type AparAsset = {
  serialNumber: string
  locationId: string
  currentArea: string
  currentLocation: string
  // existing operational fields unchanged
}
```

`AparEvent` and `AparFinding` replace `aparId` with `serialNumber`. New events also record `locationId`; existing `area` and `location` remain as immutable history values.

`serialMaximums/{category}` fields:

```ts
type AparSerialMaximum = { maximum: number }
```

## UI

Master form shows a separate `ID Lokasi` field. Serial form is three controls: fixed `WFPDN` prefix, read-only category derived from type, and number input. A preview shows final serial. Serial is immutable after creation. Relocation changes location ID, area, and location; it does not change QR identity.

Master lists, details, search, confirmation prompts, event history, findings, overview, and recap show serial as APAR identity and location ID as location code.

## Migration Safety

Firestore does not support document-ID rename. Migration first validates all source documents, serial formats, serial uniqueness, and target collisions. It then uses batches under Firestore's 500-write limit to create serial-ID assets, update events/findings, and delete old assets. Dry-run is default. `--apply` requires explicit approval, authenticated admin credentials, and a successful dry-run.

## Security

APAR rules keep path scope. Asset updates permit only current summary fields for non-admin users. Event and finding author-update guards freeze `serialNumber`; create rules require actor/openedBy to match caller. Rules will replace `aparId` immutability checks with `serialNumber` and permit only approved event snapshot fields.

## Verification

- Unit tests prove serial parsing, format/category logic, next-number validation, location-ID validation, QR URL parsing, seed mappings, recap mappings, and migration planning.
- Firestore emulator tests prove serial-ID asset lookup, event/finding linkage, mutable relocation location ID, and stale lower serial rejection after a higher serial updates then retains its atomic counter lock.
- Run APAR test suite, `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, `git diff --check`, and migration dry-run.
- Manually QA create, edit, relocation, QR scan, user inspection/report, admin history/finding edits, QR printing, and recap export.
