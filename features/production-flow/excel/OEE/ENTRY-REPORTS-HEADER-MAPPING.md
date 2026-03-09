# Entry vs Reports Header Mapping

Dokumen ini mencatat kesamaan header antara:

- `2. OEE & EPE Report - UPA - WF - Analysis Format Februari 2026 Pandaan Rev2.xlsx` (sheet `Entry`)
- `Reports.xls` (sheet `Sheet1`)

## Exact Match (nama header sama persis)

| Entry Header | Entry Col | Reports Header | Reports Col |
|---|---:|---|---:|
| Regu | J | Regu | J |
| OEE | AO | OEE | N |

## Semantic Match (nama berbeda, makna kurang lebih sama)

| Entry Header | Entry Col | Reports Header | Reports Col | Catatan |
|---|---:|---|---:|---|
| Tanggal | D | TrxTgl | A | Tanggal transaksi |
| BU | B | KodePT | D | Kode unit bisnis/perusahaan |
| PLANT | C | KodePabrik | E | Kode plant/site |
| Line | E | KodeMesin / NamaMesin | F / G | Entry pakai `LINE##`, Reports pakai `WF-FGLINE##` + nama line |
| Shift | I | NamaShift / KodeShift | I / H | Entry numerik (1/2/3), Reports punya kode `SHF...` + nama |
| Regu | J | Regu | J | Sama persis |
| Item No. | F | KodeItem | Q | Identitas item |
| Description | G | DescrItem | R | Deskripsi item |
| Calendar Time | L | CalendarTime | P | Waktu kalender (menit) |
| No Order | M | [Tidak Ada Order] | T | Komponen schedule loss |
| Break time | N | [Istirahat] | U | Komponen schedule loss |
| Mainte nance / Overhaul | O | [Maintenance] | V | Komponen schedule loss |
| Trial | P | [Trial] | W | Komponen schedule loss |
| Schedule Loss | X | TotalScheduleLoss | X | Total schedule loss |
| Planned Downtime | AA | TotalPlannedDT | Y | Total planned downtime |
| Unplanned Downtime | AB | TotalUnplannedDT | Z | Total unplanned downtime |
| Standard Ouput | AG | StandardOutput | AA | Output standar |
| Good Output | AL (ctn) / AM (kg) | TotalGoodQty | AB | Perlu validasi satuan saat transformasi |
| Rejects | AK | TotalBSQty | AC | Perlu validasi satuan saat transformasi |
| Actual Output | AH | TotalInput | AD | Perlu validasi satuan saat transformasi |
| Availability Rate | AD | AR | K | Reports cenderung skala persen (0-100), Entry cenderung rasio (0-1) |
| Performance Rate | AJ | PR | L | Reports cenderung skala persen (0-100), Entry cenderung rasio (0-1) |
| Quality Rate | AN | QR | M | Reports cenderung skala persen (0-100), Entry cenderung rasio (0-1) |
| OEE | AO | OEE | N | Sama metrik inti |

## Header yang hanya ada di Entry (tidak ada padanan langsung di Reports)

- `Ka. Shift`
- `DESTI NATION`
- Detail planned downtime: `SET UP`, `CHANGE OVER`, `SHUT DOWN`
- Detail unplanned downtime: `Machine Downtime`, `Production Downtime`, `Material Downtime`, `Other Downtime`
- `Machine Planned Time`, `Utilization Rate`, `Available Time`
- `Capacity (Design Speed)`, `Planned Output`, `Speed Loss`
- `TEEP`
- Blok EPE: `Rencana Produksi`, `Kapasitas Terpasang`, `Efektivitas Mesin`, `Efektivitas Produksi`, `Produktivitas`, `Efisiensi`, `EPE`
- Helper codes: `Code Tgl LD`, `Code Shift LD`, `Code Line DT`, `Code Shift DT`, `Code Regu LD`
- Remark fields: `PRODUCTION DOWNTIME`, `MACHINE DOWNTIME`

## Header yang hanya ada di Reports (tidak ada padanan langsung di Entry)

- `NIK`
- `PIC`
- `TrxHeaderId`
- `Keterangan`

## Catatan implementasi parser

- Untuk integrasi data, aman pakai key gabungan: `tanggal + line/kodeMesin + shift + regu`.
- Normalisasi yang direkomendasikan:
  - `Line` (`LINE09`) <-> `KodeMesin` (`WF-FGLINE09`)
  - `Shift` (1/2/3) <-> `NamaShift` (`Shift 1/2/3`) atau `KodeShift` (`SHF0005/6/7`)
  - Rate (`AR/PR/QR/OEE`) samakan skala (persen vs rasio) sebelum dibandingkan.
