# Sheet "Entry" — Referensi Lengkap

Sheet Entry adalah sheet utama untuk mencatat data OEE harian di PT Ultra Prima Abadi. Setiap baris merekam satu kombinasi tanggal, line, shift, dan item yang diproduksi.

## Struktur Sheet

- **61 kolom** (A sampai BI)
- **4 baris header** (Row 1-4), dengan hierarchy: super-category → category → unit → nama kolom
- **Data mulai Row 5** (setiap baris = satu record)
- Jumlah data: ~544 baris (untuk bulan Juni 2026, 8 line × 3 shift × ~22 hari)

## Kolom Input (Diisi Manual Operator)

Bagian ini diisi oleh operator produksi setiap shift selesai.

| Kolom | Nama | Keterangan |
|-------|------|------------|
| D | Tanggal | Tanggal produksi |
| E | Line | Nomor line (LINE09, LINE18, LINE19, LINE20, LINE21, LINE22, LINE23, LINE24) |
| F | Item No. | Kode item produk |
| G | Description | Nama produk |
| H | DESTINATION | Tujuan (Local / Export) |
| I | Shift | Shift (1, 2, atau 3) |
| J | Regu | Regu (G, H, atau I) |
| K | Ka. Shift | Kepala Shift (otomatis dari sheet Drop Down) |
| L | Calendar Time | Waktu total shift dalam menit. Standar: 480 menit (8 jam) |

### Schedule Loss (Waktu Hilang karena Jadwal)

| Kolom | Nama | Keterangan |
|-------|------|------------|
| M | No Order | Waktu menunggu order |
| N | Break time | Waktu istirahat |
| O | Maintenance / Overhaul | Waktu maintenance terjadwal |
| P | Trial | Waktu uji coba |

### Planned Downtime (Henti Mesin Terencana)

| Kolom | Nama | Keterangan |
|-------|------|------------|
| Q | SET UP | Waktu persiapan mesin |
| R | CHANGE OVER | Waktu ganti produk |
| S | SHUT DOWN | Waktu matikan mesin |

### Unplanned Downtime (Henti Mesin Tidak Terencana)

| Kolom | Nama | Keterangan |
|-------|------|------------|
| T | Machine Downtime | Waktu henti karena kerusakan mesin |
| U | Production Downtime | Waktu henti karena masalah produksi |
| V | Material Downtime | Waktu henti karena kehabisan material |
| W | Other Downtime | Waktu henti karena alasan lain |

### Kolom Teks (Opsional)

| Kolom | Nama | Keterangan |
|-------|------|------------|
| BD | PRODUCTION DOWNTIME | Keterangan teks untuk downtime produksi |
| BI | MACHINE DOWNTIME | Keterangan teks untuk downtime mesin |

## Kolom Hasil Kalkulasi (Formula)

### Referensi Singkat Variabel

| Singkatan | Kolom | Nama |
|-----------|-------|------|
| CT | L | Calendar Time |
| SL | X | Schedule Loss |
| MPT | Y | Machine Planned Time |
| PDT | AA | Planned Downtime |
| UDT | AB | Unplanned Downtime |
| AT | AC | Available Time |
| AR | AD | Availability Rate |
| SO | AG | Standard Output |
| AO | AH | Actual Output |
| PR | AJ | Performance Rate |
| QR | AN | Quality Rate |
| UR | Z | Utilization Rate |
| Capacity | AE | Capacity (Design Speed) |

### Time Breakdown (Waktu)

| Kolom | Nama | Formula | Arti | Penjelasan Formula |
|-------|------|---------|------|--------------------|
| X | Schedule Loss | `=SUM(M:P)` | Total waktu hilang karena jadwal | M = No Order, N = Break time, O = Maintenance, P = Trial. Jumlahkan keempatnya: waktu menunggu order + istirahat + maintenance terjadwal + trial. |
| Y | Machine Planned Time | `=IF(CT-SL<=1, 0, CT-SL)` | Waktu tersedia untuk produksi | CT = Calendar Time (L), SL = Schedule Loss (X). Waktu shift dikurangi waktu hilang jadwal. Jika hasilnya kurang dari 1 menit, anggap 0. |
| Z | Utilization Rate | `=MPT/CT` | Persentase waktu yang terpakai | MPT = Machine Planned Time (Y), CT = Calendar Time (L). Berapa persen waktu shift yang tersedia untuk produksi. |
| AA | Planned Downtime | `=SUM(Q:S)` | Total henti mesin terencana | Q = SET UP, R = CHANGE OVER, S = SHUTDOWN. Jumlahkan ketiganya: waktu setup + ganti produk + matikan mesin. |
| AB | Unplanned Downtime | `=SUM(T:W)` | Total henti mesin tidak terencana | T = Machine DT, U = Production DT, V = Material DT, W = Other DT. Jumlahkan keempatnya: semua jenis henti mesin yang tidak direncanakan. |
| AC | Available Time | `=MPT-PDT-UDT` | Waktu benar-benar produksi | MPT = Machine Planned Time (Y), PDT = Planned Downtime (AA), UDT = Unplanned Downtime (AB). Sisa waktu setelah dikurangi semua downtime. |

### Performance Metrics

| Kolom | Nama | Formula | Arti | Penjelasan Formula |
|-------|------|---------|------|--------------------|
| AD | Availability Rate (AR) | `=AT/MPT` | Ketersediaan mesin | AT = Available Time (AC), MPT = Machine Planned Time (Y). Berapa persen waktu produksi yang tidak hilang karena downtime. |
| AE | Capacity (Design Speed) | VLOOKUP dari Capacity | Kecepatan desain mesin (kg/menit) | Cari kecepatan mesin dari sheet Capacity berdasarkan Destination + Item. Setiap mesin punya kecepatan desain berbeda. |
| AF | Planned Output | `=Capacity × (MPT-PDT)` | Output yang direncanakan | Capacity = kolom AE, MPT = kolom Y, PDT = Planned Downtime (AA). Kecepatan desain dikalikan waktu setelah planned downtime. |
| AG | Standard Output | `=Capacity × AT` | Output standar | Capacity = kolom AE, AT = Available Time (AC). Kecepatan desain dikalikan waktu benar-benar produksi. Target output realistis. |
| AH | Actual Output | `=Good Output + Rejects` | Output aktual | Good Output = kolom AM, Rejects = kolom AK. Total produk keluar dari mesin, bagus dan reject. |
| AI | Speed Loss | `=(SO-AO)/Capacity` | Kehilangan kecepatan | SO = Standard Output (AG), AO = Actual Output (AH), Capacity = kolom AE. Selisih output dibagi kecepatan desain = berapa menit mesin lambat. |
| AJ | Performance Rate (PR) | `=AO/SO` | Efisiensi kecepatan mesin | AO = Actual Output (AH), SO = Standard Output (AG). Seberapa dekat mesin berjalan ke kecepatan standar. |

### Quality & Final

| Kolom | Nama | Formula | Arti | Penjelasan Formula |
|-------|------|---------|------|--------------------|
| AK | Rejects | (input) | Jumlah produk reject | Diinput manual. Produk yang tidak memenuhi standar kualitas. |
| AL | Good Output (ctn) | SUMPRODUCT dari INPUT FG | Jumlah karton bagus | Hitung karton dari sheet INPUT FG: cocokkan tanggal (kolom D), item (kolom E), description (kolom F), shift (kolom I). |
| AM | Good Output (kg) | `=BeratPerCtn × JumlahCtn` | Berat produk bagus | Berat per karton dari Master FG (VLOOKUP kolom F ke Master FG kolom B:F, kolom 5) dikalikan jumlah karton (AL). |
| AN | Quality Rate (QR) | `=Good Output / Actual Output` | Kualitas produk | Good Output (AM) dibagi Actual Output (AH). Berapa persen produk bagus dari total output. |
| AO | **OEE** | `=AR × PR × QR` | Overall Equipment Effectiveness | AR = Availability Rate (AD), PR = Performance Rate (AJ), QR = Quality Rate (AN). Kalikan ketiganya. |
| AP | TEEP | `=UR × OEE` | Total Effective Equipment Performance | UR = Utilization Rate (Z), OEE = kolom AO. Efektivitas dari total waktu shift (termasuk waktu tidak tersedia). |

### EPE (Extended metrics)

| Kolom | Nama | Formula | Arti | Penjelasan Formula |
|-------|------|---------|------|--------------------|
| AQ | Rencana Produksi (kg) | (input) | Target produksi | Diinput manual oleh perencana. Target berat produk yang harus dicapai. |
| AR | Rencana Produksi (ctn) | `=BeratPerCtn × TargetKg` | Target dalam karton | Berat per karton dari Master FG (VLOOKUP kolom F ke Master FG kolom B:F, kolom 5) dikalikan target produksi (AQ). |
| AS | Kapasitas Terpasang | VLOOKUP dari Capacity × No Order | Kapasitas mesin | Kecepatan desain dari Capacity (kolom AE) dikalikan No Order (kolom M). Kapasitas maksimal mesin untuk order tersebut. |
| AT | Efektivitas Mesin | `=Good Output / Kapasitas` | Persentase efektivitas | Good Output (AM) dibagi Kapasitas Terpasang (AS). Berapa persen kapasitas mesin yang menghasilkan produk bagus. |
| AU | Efektivitas Produksi | `=Good Output / Rencana` | Persentase pencapaian target | Good Output (AM) dibagi Rencana Produksi (AR). Seberapa dekat aktual dengan target. |
| AV | Produktivitas | `=Good Output / Actual Output` | Persentase produk bagus dari aktual | Good Output (AM) dibagi Actual Output (AH). Sama dengan QR, dipakai untuk kalkulasi EPE. |
| AW | Efisiensi | `=OEE` (copy) | Salinan OEE | Nilai OEE (kolom AO) yang disalin untuk kalkulasi EPE. |
| AX | EPE | `=Efisiensi × Produktivitas × Efektivitas Produksi` | Extended Performance Effectiveness | Efisiensi (AW) × Produktivitas (AV) × Efektivitas Produksi (AU). Metrik lebih luas dari OEE. |

## Alur Kalkulasi

```
Calendar Time (480 menit)
  │
  ├─ Schedule Loss = NoOrder + Break + Maint + Trial
  │     │
  │     ▼
  │   Machine Planned Time (MPT) = CT - SL
  │     │
  │     ├─ UR = MPT / CT
  │     │
  │     ├─ Planned DT = SETUP + CHANGEOVER + SHUTDOWN
  │     │
  │     ├─ Unplanned DT = Machine + Production + Material + Other
  │     │     │
  │     │     ▼
  │     │   Available Time (AT) = MPT - PDT - UDT
  │     │     │
  │     │     ▼
  │     │   AR = AT / MPT
  │     │
  │     └─ Standard Output = Capacity × AT
  │           │
  │           ├─ Actual Output = Good + Rejects
  │           │     │
  │           │     ├─ PR = AO / SO
  │           │     │
  │           │     └─ QR = Good / AO
  │           │           │
  │           │           ▼
  │           │         OEE = AR × PR × QR
  │           │              │
  │           │              ▼
  │           │            TEEP = UR × OEE
```

## Contoh Perhitungan

### Data Input

Baris ke-86 di Excel (Row 90):

| Field | Nilai |
|-------|-------|
| Tanggal | 04/06/2026 |
| Line | LINE09 |
| Item | 1216-1010136029 (WF CH 100g) |
| Shift | 2 |
| Regu | G |
| Calendar Time | 480 menit |
| No Order | - |
| Break time | - |
| Maintenance | - |
| Trial | - |
| SET UP | 240 menit |
| CHANGE OVER | - |
| SHUT DOWN | - |
| Machine Downtime | 30 menit |
| Production Downtime | - |
| Material Downtime | - |
| Other Downtime | - |

### Langkah 1: Schedule Loss & MPT

```
Schedule Loss = 0 + 0 + 0 + 0 = 0 menit
Machine Planned Time = 480 - 0 = 480 menit
Utilization Rate = 480 / 480 = 100%
```

Tidak ada waktu hilang karena jadwal. Seluruh 480 menit tersedia untuk produksi.

### Langkah 2: Downtime & Available Time

```
Planned DT = 240 + 0 + 0 = 240 menit
Unplanned DT = 30 + 0 + 0 + 0 = 30 menit
Available Time = 480 - 240 - 30 = 210 menit
```

Mesin mengalami henti terencana 240 menit (SET UP) dan henti tidak terencana 30 menit (Machine DT). Sisa waktu produksi: 210 menit.

### Langkah 3: Availability Rate

```
AR = 210 / 480 = 43.75%
```

Mesin tersedia untuk produksi sebesar 43.75% dari total waktu shift.

### Langkah 4: Output & Performance Rate

Asumsi Capacity (Design Speed) dari sheet Capacity = 0.5 kg/menit:

```
Standard Output = 0.5 × 210 = 105 kg
Actual Output = Good Output + Rejects

Jika Actual Output = 90 kg:
PR = 90 / 105 = 85.71%
```

Mesin berjalan pada 85.71% dari kecepatan standar.

### Langkah 5: Quality Rate

```
Jika Good Output = 85 kg:
QR = 85 / 90 = 94.44%
```

Dari 90 kg yang dihasilkan, 85 kg merupakan produk bagus (94.44%).

### Langkah 6: OEE & TEEP

```
OEE = AR × PR × QR
    = 43.75% × 85.71% × 94.44%
    = 35.33%

TEEP = UR × OEE
     = 100% × 35.33%
     = 35.33%
```

OEE 35.33% artinya dari total waktu shift, 35.33% menghasilkan produk bagus. Penurunan terbesar dari Availability (43.75%) karena SET UP 240 menit.

## Referensi Lintas Sheet

| Sheet | Fungsi | Kolom yang Di-referensi |
|-------|--------|------------------------|
| Drop Down | Lookup nama Ka. Shift | K (Ka. Shift) → VLOOKUP dari kolom V:Y |
| Capacity | Lookup Design Speed | AE (Capacity) → VLOOKUP dari kolom A:I, kolom 9 |
| Master FG | Lookup berat per karton | AM (Good Output) → VLOOKUP dari kolom B:F, kolom 5 |
| INPUT FG | Hitung Good Output (ctn) | AL (Good Output ctn) → SUMPRODUCT dengan kondisi matching |
| Line Dashboard | Filter line aktif | AY-AZ (Code) → AND condition untuk dashboard |
| Date Trends | Filter tanggal aktif | BA-BB (Code) → AND condition untuk dashboard |

## Tips Troubleshooting

| Masalah | Kemungkinan Penyebab | Solusi |
|---------|---------------------|--------|
| AR = 0% | MPT = 0 (Schedule Loss = Calendar Time) | Cek apakah semua waktu diisi ke Schedule Loss |
| PR > 100% | Actual Output > Standard Output | Periksa apakah Capacity benar atau Actual terlalu tinggi |
| QR = 0% | Good Output = 0 | Cek apakah semua produk reject atau formula AL bermasalah |
| OEE = 0% | Salah satu rate = 0 | Cak AR, PR, QR secara terpisah |
| Capacity = 0 | Item tidak ada di sheet Capacity | Tambahkan item ke sheet Capacity atau cek format nama |
