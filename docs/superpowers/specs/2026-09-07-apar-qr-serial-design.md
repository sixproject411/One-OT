# APAR QR Serial Label Design

## Goal

Show each APAR serial number beside its stable QR asset ID in QR label dialog, printed labels, and public APAR card.

## Scope

- QR payload stays the canonical APAR ID URL only.
- Single and bulk print show `No. Seri: <serialNumber>` beneath APAR ID.
- QR label dialog and `/apar/[aparId]` show the same serial number.
- Missing legacy serial numbers render `—`.

## Design

`QrPrintAsset` accepts optional `serialNumber`. `QrLabelDialog` accepts same optional prop and callers pass current asset value. Master QR selection stores ID and serial together, avoiding another Firestore read. Public card reads serial from its loaded asset.

No schema, Firestore, QR encoding, scanner, or master/history display changes.

## Verification

- QR print test asserts escaped serial text appears in single and chunked documents.
- Run APAR rules test, lint, TypeScript check, and production build.
