# Downtime Oven Design

## Goal

Persist daily DT Oven recap independently from raw per-event Downtime data, then expose it in Rekap Data.

## Input And Output

- Source sheet: exact name `DT Oven`.
- Read date columns only. P1-P5 aggregates, summaries, and `% Down Time` are excluded.
- Each Line block contributes daily rows with `Tanggal`, `Line`, `Rencana Produksi (menit)`, `Waktu Down Time (menit)`, and `Jam Produksi Efektif (menit)`.
- Zero values remain valid rows.

## Storage

- Collection: `projects/{projectId}/productionFlowDowntimeOven/{YYYY-MM}`.
- One document per month.
- Document stores normalized AoA, standard upload metadata, user, and server timestamp.
- Raw Downtime remains in `productionFlowDowntime`, with its existing per-sheet documents.

## Upload Behavior

- Bundle and single-file Downtime saves keep existing raw-sheet logic.
- When `DT Oven` exists, parse and save it alongside raw data.
- Missing `DT Oven` is valid and does not block raw Downtime saves.
- A DT Oven write failure is shown to user; it is never silently skipped.

## Rekap Data

- Add independent `Downtime Oven` card in `OEE & Downtime`.
- Reuse standard database preview, export, and delete behavior.
