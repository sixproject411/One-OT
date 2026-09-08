# APAR Monthly Recap Export Design

## Goal

Download a monthly APAR inspection recap workbook matching `features/apar-management/public/F.425.IC CO Rekap Pemeriksaan APAR BULAN Agustus  2026.xlsx` layout.

## Data

- User selects month in Overview.
- Workbook has five sheets: Produksi, QC, Teknik, PPIC, Logistik.
- Every asset appears in its current-area sheet, sorted by APAR ID.
- Inspection columns use only latest inspection dated in selected month. Assets without one remain listed with inspection columns empty.
- Master columns come from current asset data.
- Checklist `OK` writes `V`; `N.OK` writes blank.
- Powder assets write `V` in Hijau. Non-powder assets write raw `pressurePsi` in Merah when present.

## Layout

- Replicate title, merged headers, thin borders, widths, row heights, legend, signature footer, print area, and fit-to-page from source template.
- Expired date comes from asset. Refill date and day-note cells remain Excel formulas.
- Inspection date and signature fields stay blank for manual completion. Checklist HRGA stays blank.

## Boundaries

- Browser-only dynamic `exceljs` import; no dependency or Firestore writes.
- Workbook is generated from Overview subscription state.

## Verification

- Unit tests cover month filtering, latest-inspection selection, pressure, checklist markers, missing-inspection fallback, and five sheets.
- Run lint, TypeScript check, production build, then open generated workbook beside source template.
