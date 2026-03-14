# SPEC Excel-Friendly (3 Sheet)

Ini versi yang lebih sederhana dan tidak terlalu SQL-heavy.

## Sheet Wajib

1. `SPEC_INPUT`
   - Isi nilai input/manual/reference dari sheet `SPEC` asli.
   - Satu baris = satu metric input.
2. `SPEC_CALC`
   - Isi nilai hasil hitung (evaluated value).
   - Satu baris = satu metric turunan.
3. `SPEC_FORMULA`
   - Registry rumus asli Excel untuk audit business logic.
   - Satu baris = satu formula source cell.

## Kunci yang Dipakai

- `profile_id`: profil spec (contoh: `CH-M1`, `CH-M2_6`).
- `metric_key`: kunci stabil untuk parser TypeScript.
- `source_cell`: jejak balik ke sel asli di `SPEC`.

## Aturan Isi Data

- Jangan merge cell di ketiga sheet ini.
- Untuk angka, isi `numeric_value` atau `evaluated_value` dengan format desimal standar (`.`).
- Jika nilai error (`#DIV/0!`), set `value_kind=error` dan isi `error_value`.
- `SPEC_CALC.formula_id` harus refer ke `SPEC_FORMULA.formula_id`.

## Mapping Singkat ke Parser TS

- `SPEC_INPUT` -> source input untuk model domain.
- `SPEC_CALC` -> hasil hitung siap pakai.
- `SPEC_FORMULA` -> lineage dan audit ketika perlu recalc/debug.

## File Template

- `SPEC_INPUT.template.csv`
- `SPEC_CALC.template.csv`
- `SPEC_FORMULA.template.csv`

Silakan copy ketiga template CSV tersebut ke workbook baru (3 sheet) atau dipakai langsung sebagai sumber import parser.
