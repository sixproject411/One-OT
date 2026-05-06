# Penjelasan Perbedaan Persentase PvA Karton vs PvA Berat

## Inti Jawaban

- **Persentase per item/baris produk:** biasanya **sama** antara PvA Karton dan PvA Berat.
- **Persentase TOTAL LINE dan GRAND TOTAL:** bisa **berbeda**, dan itu **wajar**.
- Ini **bukan bug**, tetapi efek dari perhitungan berat yang memakai **bobot berbeda per item** (`Kg/Ctn`).

## Kenapa Per Item Bisa Sama?

Pada level per item, rumusnya seperti ini:

### PvA Karton

```text
% = Actual Qty / Plan Qty x 100
```

### PvA Berat

```text
% = (Actual Qty x Kg/Ctn) / (Plan Qty x Kg/Ctn) x 100
```

Karena `Kg/Ctn` di atas dan di bawah **sama**, nilainya saling menghilangkan.

Jadi hasilnya:

```text
% Berat = Actual Qty / Plan Qty x 100
```

Artinya, **persentase per item akan sama** dengan PvA Karton.

## Contoh Perhitungan Per Item

Contoh item:

- Plan = `4.331`
- Actual = `4.331`
- Kg/Ctn = `1.8`

### PvA Karton

```text
% = 4.331 / 4.331 x 100 = 100%
```

### PvA Berat

```text
% = (4.331 x 1.8) / (4.331 x 1.8) x 100
  = 7.795,8 / 7.795,8 x 100
  = 100%
```

Hasilnya **sama**.

## Kenapa TOTAL LINE dan GRAND TOTAL Bisa Beda?

Karena pada level total, item yang dijumlahkan **tidak punya bobot yang sama**.

### PvA Karton

Semua item dijumlahkan sebagai **qty/karton** biasa.

```text
% Total Karton = total actual qty / total plan qty x 100
```

### PvA Berat

Setiap item lebih dulu dikonversi ke berat memakai `Kg/Ctn`, lalu baru dijumlah.

```text
% Total Berat = total actual berat / total plan berat x 100
```

Karena setiap item punya `Kg/Ctn` berbeda, kontribusi tiap item ke total juga berbeda.

Item yang lebih berat akan lebih dominan pada TOTAL PvA Berat.

## Contoh Skenario 1: Semua Item Punya Kg/Ctn Sama

| Item | Plan | Actual | Kg/Ctn |
|---|---:|---:|---:|
| A | 100 | 150 | 2 |
| B | 200 | 250 | 2 |

### PvA Karton

```text
% = (150 + 250) / (100 + 200) x 100
  = 400 / 300 x 100
  = 133,33%
```

### PvA Berat

```text
% = (150x2 + 250x2) / (100x2 + 200x2) x 100
  = (300 + 500) / (200 + 400) x 100
  = 800 / 600 x 100
  = 133,33%
```

Karena semua `Kg/Ctn` sama, hasil TOTAL juga **sama**.

## Contoh Skenario 2: Kg/Ctn Berbeda, Persentase TOTAL Jadi Beda

| Item | Plan | Actual | Kg/Ctn |
|---|---:|---:|---:|
| A | 100 | 150 | 2 |
| B | 200 | 250 | 5 |

### PvA Karton

```text
% = (150 + 250) / (100 + 200) x 100
  = 400 / 300 x 100
  = 133,33%
```

### PvA Berat

```text
% = (150x2 + 250x5) / (100x2 + 200x5) x 100
  = (300 + 1250) / (200 + 1000) x 100
  = 1550 / 1200 x 100
  = 129,17%
```

Hasil TOTAL jadi **berbeda** walaupun data per item tetap benar.

Penyebabnya: item B punya `Kg/Ctn` lebih besar, jadi pengaruhnya ke total lebih dominan.

## Contoh Skenario 3: Analogi Mudah untuk Manager

Bayangkan ada 2 barang:

| Barang | Qty Plan | Qty Actual | Bobot |
|---|---:|---:|---:|
| Barang Ringan | 10 | 20 | 1 kg |
| Barang Berat | 10 | 10 | 5 kg |

### Kalau dihitung Karton/Qty

```text
Plan = 10 + 10 = 20
Actual = 20 + 10 = 30
% = 30 / 20 x 100 = 150%
```

### Kalau dihitung Berat

```text
Plan = (10x1) + (10x5) = 60 kg
Actual = (20x1) + (10x5) = 70 kg
% = 70 / 60 x 100 = 116,67%
```

Jadi:

- versi **qty/karton** bilang naik besar, karena jumlah barang ringan naik banyak
- versi **berat** bilang kenaikannya lebih kecil, karena barang berat tidak ikut naik

Ini menjelaskan kenapa TOTAL PvA Berat bisa beda dari TOTAL PvA Karton.

## Kesimpulan Singkat untuk Disampaikan ke Manager

Gunakan kalimat berikut:

> Pada level item, persentase PvA Karton dan PvA Berat sama karena faktor `Kg/Ctn` saling menghilangkan di pembilang dan penyebut. Tetapi pada level subtotal line dan grand total, persentasenya bisa berbeda karena PvA Berat menghitung kontribusi setiap item berdasarkan bobot riilnya. Jadi item dengan `Kg/Ctn` lebih besar akan lebih dominan dalam total. Karena itu selisih persentase di total adalah hal yang wajar dan secara matematis memang benar.

## Ringkasan Akhir

| Level | PvA Karton vs PvA Berat | Status |
|---|---|---|
| Per item / per row | Sama | Normal |
| TOTAL LINE | Bisa beda | Normal |
| GRAND TOTAL | Bisa beda | Normal |

## Hasil Pengecekan pada File Output Saat Ini

- Semua **row item**: persentase Karton dan Berat **match**.
- Yang berbeda hanya:
  - `TOTAL LINE 09`
  - `TOTAL LINE 18`
  - `TOTAL LINE 20`
  - `TOTAL LINE 21`
  - `TOTAL LINE 22`
  - `TOTAL LINE 24`
  - `TOTAL`

Itu artinya implementasi saat ini **sudah konsisten** dengan logika bisnis dan matematika berat.
