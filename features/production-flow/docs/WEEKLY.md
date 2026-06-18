# Weekly PRD WF PDN - P2 Mei 2026

## 1. Identitas Dokumen

**Judul:** Produktivitas Pabrik Wafer Pandaan  
**Periode:** Weekly P2 Mei 2026  
**Tanggal OEE:** 11–17 Mei 2026  
**Area:** Wafer Pandaan  
**Fokus utama:** Pencapaian hasil produksi, OEE, BS bahan baku, BS bahan kemas, dan MPP produksi.

---

## 2. Struktur Utama Dokumen

Dokumen ini terdiri dari beberapa bagian utama:

1. Pencapaian hasil Mei
2. Pencapaian OEE
3. Analisa dan evaluasi downtime per line
4. Pencapaian BS bahan baku
5. Analisa dan evaluasi BS bahan baku
6. Pencapaian BS bahan kemas
7. Analisa dan evaluasi BS bahan kemas
8. MPP produksi / ratio TK
9. Penutup

---

## 3. Pencapaian Hasil Mei

Bagian ini membandingkan hasil produksi berdasarkan:

- **RP 080526 - Estimasi**
- **RP 160526 - Update**

Tujuan bagian ini adalah melihat perbedaan antara rencana awal dan update realisasi produksi pada tiap line, item, dan kategori produk.

---

## 4. Pencapaian OEE P2 Mei 2026

Periode OEE yang ditampilkan adalah **11–17 Mei 2026 (P2)**.

### 4.1 Parameter OEE yang Digunakan

Tabel OEE menggunakan beberapa parameter utama:

| Parameter | Keterangan |
|---|---|
| Calendar Time | Total waktu kalender produksi |
| Machine Planned Time | Waktu mesin yang direncanakan untuk produksi |
| Planned Downtime | Downtime yang sudah direncanakan |
| Unplanned Downtime | Downtime yang tidak direncanakan |
| Available Time | Waktu tersedia setelah downtime |
| Standard Output | Output standar berdasarkan waktu dan kapasitas |
| Actual Output | Output aktual |
| Good Output | Output aktual yang memenuhi standar |
| UR% | Utilization Rate |
| AR% | Availability Rate |
| PR% | Performance Rate |
| QR% | Quality Rate |
| OEE% | Overall Equipment Effectiveness |

Secara konsep umum, OEE dihitung dari kombinasi **Availability × Performance × Quality**, sehingga angka OEE bukan hanya menunjukkan output akhir, tetapi juga memisahkan kerugian dari sisi downtime, speed loss, dan quality loss. :contentReference[oaicite:2]{index=2}

---

## 5. Ringkasan OEE per Line

| Line | OEE | Catatan Awal |
|---|---:|---|
| Line 9 | 60.39% | Banyak downtime MP, spreading, cutting, coding, dan ATM |
| Line 18 | 66.57% | Kendala roundbelt oven dan WF berantakan |
| Line 19 | 77.75% | OEE relatif lebih baik, downtime lebih kecil |
| Line 20 | 63.41% | Dominan kendala roundbelt oven dan opticbelt gripper |
| Line 21 | 77.88% | Kendala cooler dan roundbelt oven |
| Line 22 | 55.20% | OEE rendah, issue MP26 dan roundbelt |
| Line 23 | 51.92% | OEE terendah, dominan MP02 dan oven |
| Line 24 | 60.67% | Kendala MP05, oven, MP66, dan adonan |

---

# 6. Analisa dan Evaluasi OEE per Line

## 6.1 Line 9

### AS IS

**OEE Line 9:** 60.39%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 11 | 20 menit | MP46 | Rantai dough T putus | 76 ctn |
| 11 | 25 menit | MP01 | End seal sudut 1 luka sobek | 95 ctn |
| 11 | 60 menit | MP45 | Pusher nomor 1 macet | 228 ctn |
| 11 | 20 menit | MP47 | Dorongan pusher berantakan | 76 ctn |
| 11 | 60 menit | MP01 | Kemasan lari dan meleset | 228 ctn |
| 12 | 15 menit | MP47 | Lidah konformator bengkok | 57 ctn |
| 12 | 40 menit | ATM | Pompa transfer mixer ke holding kempos | 152 ctn |
| 12 | 15 menit | Spreading | Selang angin pneumatic pisau cream pecah | 57 ctn |
| 12 | 15 menit | Cutting | Conveyor metal detector macet | 57 ctn |
| 12 | 20 menit | MP01 | Kemasan sering meleset | 76 ctn |
| 13 | 15 menit | Coding | Coding blur dan tergores | 57 ctn |
| 15 | 20 menit | Coding | Coding alarm | 76 ctn |
| 15 | 20 menit | MP01 | Suhu trip, alarm SERR | 76 ctn |

### Pola Masalah

Masalah Line 9 tersebar di beberapa titik proses:

- MP / packing machine
- ATM
- Spreading
- Cutting
- Coding

Downtime terbesar berasal dari MP dan ATM. Masalah MP cukup berulang, terutama pada pusher, kemasan meleset, jaw, dan konformator.

### Corrective Action

Beberapa tindakan yang dilakukan:

- Setting speed servo pusher
- Setting produk position
- Setting jaw, elevation, dan pisau jaw
- Setting formator dan rol angel
- Cleaning membran pompa depa
- Ganti selang angin pneumatic
- Cleaning head print coding
- Cek kabel thermocouple dan sambung ulang kabel

### Preventive Action yang Perlu Diperkuat

Preventive action pada banyak slide masih kosong atau terlalu generik. Untuk Line 9, preventive action sebaiknya diarahkan ke:

- Checklist harian kondisi pusher dan jaw sebelum start
- Verifikasi posisi formator dan eyemark sebelum running
- Pemeriksaan selang pneumatic area spreading
- Pemeriksaan kondisi coding sebelum shift produksi
- Inspeksi rantai dough T dan komponen transfer produk

---

## 6.2 Line 18

### AS IS

**OEE Line 18:** 66.57%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 23 | 50 menit | Oven | Roundbelt oven putus | 183 ctn |
| 23 | 15 menit | Cutting | WF berantakan di table ASV | 55 ctn |
| 24 | 15 menit | Spreading | Sheet jatuh dari TBK ke infeed sheet spreading | 55 ctn |

### Pola Masalah

Masalah Line 18 lebih terkonsentrasi pada aliran produk sebelum dan sesudah oven:

- Roundbelt oven
- Table ASV
- Transfer sheet dari TBK ke spreading

### Corrective Action

- Sambung ulang roundbelt
- Setting ketinggian table ASV
- Setting guide input WF
- Setting speed control table
- Adjust rantai
- Setting sensor cam
- Setting parameter

### Catatan

Line 18 tidak memiliki terlalu banyak kejadian, tetapi satu kejadian roundbelt oven putus memberikan loss output yang cukup besar.

---

## 6.3 Line 19

### AS IS

**OEE Line 19:** 77.75%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 11 | 10 menit | Spreading | Spreading tiba-tiba off, alarm safety switch | 47 ctn |
| 11 | 15 menit | Spreading | Belt TBK putus 1 pcs | 70 ctn |
| 15 | 20 menit | Oven | Roundbelt take off putus 1 pcs | 93 ctn |
| 16 | 10 menit | Spreading | Roundbelt spreading putus 1 pcs | 47 ctn |

### Pola Masalah

Line 19 memiliki OEE relatif tinggi dibanding line lain. Kendala didominasi oleh:

- Spreading
- Belt TBK
- Roundbelt take off
- Roundbelt spreading

### Corrective Action

- Reset panel / reset fault
- Tarik ulang belt TBK
- Sambung ulang roundbelt
- Tes running

### Catatan

Loss output relatif kecil dan downtime tidak terlalu panjang. Fokus improvement cukup diarahkan ke pengecekan belt dan roundbelt sebelum start produksi.

---

## 6.4 Line 20

### AS IS

**OEE Line 20:** 63.41%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 11 | 25 menit | Oven | Roundbelt take off putus 1 pcs | 120 ctn |
| 11 | 20 menit | Oven | Roundbelt take off putus 1 pcs | 96 ctn |
| 11 | 25 menit | Oven | Roundbelt take off putus 1 pcs | 120 ctn |
| 11 | 25 menit | Oven | Roundbelt take off putus 1 pcs | 120 ctn |
| 12 | 20 menit | Oven | Roundbelt take off putus 1 pcs | 96 ctn |
| 12 | 30 menit | MP24 | Opticbelt gripper putus | 144 ctn |

### Pola Masalah

Line 20 sangat jelas memiliki masalah berulang pada:

- Roundbelt take off oven
- Opticbelt gripper MP24

### Corrective Action

- Sambung ulang roundbelt
- Ganti roundbelt dari line lain
- Setting plat guide roundbelt
- Ganti opticbelt type T5-455
- Ganti bearing
- Setting kerapatan gripper
- Setting parameter

### Catatan Kritis

Roundbelt take off putus berulang dalam waktu dekat. Ini bukan lagi sekadar corrective issue, tetapi indikasi weak point mekanik. Perlu masuk ke preventive maintenance yang lebih ketat.

### Preventive Action yang Disarankan

- Inspeksi visual roundbelt take off sebelum start shift
- Standard penggantian roundbelt berdasarkan kondisi retak/pecah
- Pemeriksaan alignment plat guide roundbelt
- Pemeriksaan bearing dan tension belt
- Catatan lifetime roundbelt per line

---

## 6.5 Line 21

### AS IS

**OEE Line 21:** 77.88%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 05 | 30 menit | Cooler | Suhu cooler naik 14°C | - |
| 05 | 10 menit | Oven | Roundbelt take off putus 1 pcs | - |

### Pola Masalah

Line 21 memiliki kendala utama pada:

- Cooler
- Roundbelt oven

### Corrective Action

- Cek suhu cooler over
- Cek kondensor outdoor cooler
- Tambah air chiller
- Cleaning filter
- Tunggu suhu turun
- Sambung ulang roundbelt

### Catatan

OEE masih relatif baik, tetapi issue cooler perlu diwaspadai karena berpengaruh pada stabilitas produk setelah proses oven.

---

## 6.6 Line 22

### AS IS

**OEE Line 22:** 55.20%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 14 | 30 menit | MP26 | WF berantakan di loadermill | 76 ctn |
| 15 | 20 menit | Oven | Roundbelt take off putus 1 pcs dan roundbelt infeed TBK putus 1 pcs | 60 ctn |

### Pola Masalah

Line 22 memiliki OEE rendah, tetapi data downtime yang tercatat tidak sebanyak Line 9, Line 20, atau Line 23. Ini memberi sinyal bahwa penurunan OEE Line 22 kemungkinan tidak hanya disebabkan oleh downtime besar, tetapi juga bisa berasal dari:

- Performance loss
- Output aktual rendah terhadap standard output
- Quality loss
- Produk tidak sesuai estimasi
- Ketidaksesuaian RP / MPP dengan aktual produksi

### Corrective Action

Untuk MP26:

- Setting guide
- Setting stopper
- Setting sensor
- Setting parameter
- Pengamatan running

Untuk oven / TBK:

- Perbaikan roundbelt take off
- Perbaikan roundbelt infeed TBK

### Catatan Kritis

Line 22 perlu dianalisa lebih dalam menggunakan breakdown UR, AR, PR, dan QR. Kalau OEE rendah tetapi downtime tidak besar, kemungkinan PR atau QR ikut menarik turun.

---

## 6.7 Line 23

### AS IS

**OEE Line 23:** 51.92%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 14 | 40 menit | MP02 | Idling jaw berubah | 93 ctn |
| 14 | 170 menit | MP02 | End seal bermasalah di beberapa sudut | 397 ctn |
| 14 | 30 menit | Oven | Roundbelt take off putus 1 pcs | 70 ctn |
| 15 | 10 menit | Cutting | Belt conveyor lepas | 23 ctn |
| 15 | 125 menit | MP02 | End seal sudut 3 luka sobek dan sudut antara 2–3 kurang kuat | 292 ctn |

### Pola Masalah

Line 23 memiliki OEE paling rendah. Masalah dominan sangat jelas berada di:

- MP02
- End seal
- Idling jaw
- Oven roundbelt
- Cutting conveyor

### Corrective Action

- Setting posisi end seal
- Setting jaw
- Setting titik nol
- Setting elevation
- Setting idling
- Setting posisi produk
- Sambung ulang roundbelt
- Perbaikan conveyor
- Setting suhu dan speed idling

### Catatan Kritis

MP02 menjadi bottleneck utama Line 23. Downtime 170 menit dan 125 menit adalah major loss. Ini perlu masuk prioritas improvement.

---

## 6.8 Line 24

### AS IS

**OEE Line 24:** 60.67%

### Kendala Utama

| Tanggal | Stop Oven | Area/Mesin | Kendala | Loss Output |
|---|---:|---|---|---:|
| 11 | 15 menit | MP05 | MP tidak bisa start, tombol start error | 70 ctn |
| 11 | 30 menit | Oven | Debit adonan kecil, adonan telat dua kali | 140 ctn |
| 12 | 45 menit | Oven | Adonan telat | 210 ctn |
| 12 | 30 menit | Oven | Perbaikan electrical exhaust | 140 ctn |
| 12 | 10 menit | MP66 | Kemasan sering meleset, center seal melilin | 47 ctn |
| 13 | 15 menit | Oven | Kemasan sering meleset, center seal melilin | 70 ctn |
| 14 | 15 menit | Oven | Roundbelt infeed TBK putus 1 pcs | 70 ctn |
| 14 | 15 menit | Oven | Roundbelt infeed TBK putus 1 pcs | 70 ctn |
| 14 | 30 menit | MP66 | Sudut 1 dan 2 luka, sudut 7 tidak kuat | 140 ctn |
| 15 | 30 menit | MP66 | Suhu center seal trip | 140 ctn |

### Pola Masalah

Masalah Line 24 tersebar pada:

- MP05
- Oven
- Adonan
- Electrical exhaust
- MP66
- Roundbelt infeed TBK

### Corrective Action

- Cek panel dan tombol start
- Cek PLC dan power supply
- Cek electrical dan solenoid valve
- Ganti komponen valve yang aus
- Setting center seal
- Setting elevation
- Setting suhu
- Reset MCB
- Perbaikan roundbelt

### Catatan Kritis

Line 24 memiliki masalah campuran antara electrical, mekanik, dan proses adonan. Improvement tidak cukup hanya di MP, tetapi harus melibatkan area oven, adonan, dan sistem kontrol.

---

# 7. Pencapaian BS Bahan Baku

## 7.1 Ringkasan BS Bahan Baku per Line

| Line | BS Bahan Baku |
|---|---:|
| Line 9 | 22.58% |
| Line 19 | 9.44% |
| Line 20 | 8.37% |
| Line 21 | 14.30% |
| Line 22 | 13.30% |
| Line 23 | 10.50% |
| Line 24 | 11.13% |

---

## 7.2 Analisa BS Bahan Baku Line 21

### AS IS

**BS Line 21:** 14.30%

### Penyebab BS

#### BS Adonan

Sisa adonan di pipa pasca cleaning.

#### BS Oven Basah

BS oven basah terjadi ketika sheet dalam kondisi banyak geripis, kemudian setting depositor ke baking plate dilebarkan.

#### BS Cutting

BS cutting terjadi ketika pusher second cut macet dan tumpukan book tidak rata.

#### BS Product Book dan Baik Cutting

BS tinggi karena wafer sering berantakan di conveyor distribusi dan banyak tampungan book yang kurang terserap karena MP trouble.

#### MP Trouble

- **MP04:** Gripper patah 1 pcs
- **MP26:** End seal sudut 8 luka sobek dan end seal sudut 8 kurang kuat

### TO BE

#### Corrective Action MP04

- Ganti spring gripper 1 pcs

#### Corrective Action MP26

- Setting elevation jaw
- Setting pressing
- Setting jaw
- Setting parameter idling

#### Corrective Action BS Cutting

- Lumasi rantai
- Setting parameter
- Pengamatan
- Tes running

#### Preventive Action

- Pemeriksaan kondisi mekanik-elektrik MP
- Tes running MP dengan produk sebelum start produksi

---

## 7.3 Catatan BS Bahan Baku Line 22

### AS IS

**BS Line 22:** 13.30%

Pada slide Line 22, bagian analisa dan TO BE masih belum terisi detail.

### Catatan Audit

Line 22 perlu dilengkapi dengan:

- Penyebab dominan BS bahan baku
- Area proses penyumbang BS terbesar
- Kategori BS paling tinggi
- Corrective action
- Preventive action
- Target penurunan BS

### Kandidat Analisa Awal

Karena pada bagian OEE Line 22 terdapat kendala MP26 dan roundbelt, maka dugaan area yang perlu dicek:

- Loadermill
- MP26
- Transfer WF
- Roundbelt take off
- Roundbelt infeed TBK
- Stabilitas aliran produk menuju packing

---

# 8. Pencapaian BS Bahan Kemas

## 8.1 Struktur Analisa BS Bahan Kemas

Bagian BS bahan kemas menganalisa waste berdasarkan jenis bahan kemas, seperti:

- Allu
- Karton
- Kotak
- SW
- Jenis gramasi tertentu

Setiap line dianalisa berdasarkan:

- Nilai BS
- Mesin penyebab
- Jenis defect
- Corrective action
- Preventive action

---

## 8.2 Line 22 - BS Bahan Kemas

### AS IS

Jenis BS yang muncul pada Line 22:

| Jenis BS | Nilai |
|---|---:|
| BS Allu 33g | 4.26% |
| BS Allu 15g | 4.40% |
| BS Allu 4g | 6.91% |
| BS Kotak | 0.96% |
| BS Karton 33g | 0.02% |
| BS Karton 15g | 0.31% |

### Penyebab Masalah

| Mesin | Kendala |
|---|---|
| MP49 | Center seal perak kedalaman tidak stabil |
| MP48 | End seal sudut 8 luka alur 1 |
| MP48 | End seal sudut 2 luka inside alur 1 |
| MP04 | Center seal sering trip |
| MP48 | Main servo fault |
| MP04 | Center seal perak kedalaman |

### Corrective Action

#### MP49

- Setting konformator
- Setting pressure forming box
- Setting brush produk
- Setting rol angel
- Setting rol allu
- Pengamatan running

#### MP48

- Setting suhu parameter
- Setting baut elevation
- Setting idling
- Cek kemasan

#### MP04

- Cek thermo control kendor
- Kencangkan thermo control
- Setting suhu
- Setting eyemark

#### MP48 - Main Servo Fault

- Cek servo drive
- Cek mekanikal center
- Cek bearing indikasi macet
- Setting kerapatan center

### Preventive Action

- Pemeriksaan kondisi mekanik-elektrik MP
- Tes running MP dengan produk sebelum start produksi

### Catatan Audit

Preventive action masih terlalu umum. Untuk Line 22, preventive action bisa dibuat lebih tajam:

- Checklist thermo control MP04 sebelum start
- Verifikasi suhu center seal dan end seal sebelum running
- Pemeriksaan bearing center MP48
- Validasi posisi konformator dan pressure forming box MP49
- Trial produk awal minimal beberapa pack sebelum produksi massal
- Catat defect per MP agar repeat problem lebih mudah dilacak

---

## 8.3 Line 23 - BS Bahan Kemas

### AS IS

| Jenis BS | Nilai |
|---|---:|
| BS Allu 100g | 6.51% |
| BS Karton 100g | 0.48% |

### Penyebab Masalah

Masalah dominan berada pada **MP02**:

- Center seal tidak kuat
- Sobek karena terlalu panas
- Center seal melipat luka
- Idling jaw berubah
- End seal sudut 7 kurang kuat
- End seal sudut 9 luka sobek
- End seal sudut 1 dan 3 luka inside sobek
- End seal macet
- Idling jaw loncat

### Corrective Action

- Setting suhu
- Setting kerapatan center
- Gosok plat yang kasar
- Cek idling jaw
- Cek belt idling sobek
- Rapikan belt idling
- Setting posisi end seal
- Setting jaw
- Setting titik nol
- Setting elevation
- Setting posisi produk
- Ganti timing belt ukuran 450 H
- Setting titik nol idling

### Preventive Action

- Pemeriksaan kondisi mekanik-elektrik MP
- Tes running MP dengan produk sebelum start produksi

---

## 8.4 Line 24 - BS Bahan Kemas

### AS IS

| Jenis BS | Nilai |
|---|---:|
| BS Allu 100g | 3.50% |
| BS Allu 4g | 1.70% |
| BS Karton 100g | 0.22% |
| BS SW | 0.33% |

### Penyebab Masalah

| Mesin | Kendala |
|---|---|
| MP48 | Near jaw macet |
| MP66 | Sudut 3 kurang kuat |
| MP66 | Sudut 2 luka |
| MP66 | End seal sudut 9 luka inside alur 1 |
| MP49 | Center seal tidak kuat |
| MP49 | End seal sudut 2 luka inside |
| MP49 | End seal sudut 7 tidak kuat |
| MP66 | Suhu center seal trip |
| MP66 | Center seal melilin |

### Corrective Action

- Cek belt sering lepas
- Adjust belt
- Grease center
- Semprot belt dressing
- Setting elevation
- Setting suhu
- Setting idling
- Setting suhu center seal dan end seal
- Setting kerapatan center seal
- Setting synctune
- Setting pressure end seal
- Setting guide
- Setting penahan WF
- Cek electrical
- Reset MCB
- Setting temperature
- Setting end seal

### Preventive Action

- Pemeriksaan kondisi mekanik-elektrik MP
- Tes running MP dengan produk sebelum start produksi

---

# 9. MPP Produksi / Ratio TK

## 9.1 Line 9 P4

### Temuan

**Tango 2000 LS** di Line 9 tidak ada pada estimasi awal.

### Penyebab Ratio TK Over

- Putaran mixer tidak stabil
- Perlu penambahan belt dan oil seal
- Adonan tidak homogen
- Berat sheet tidak stabil di kisaran 84–90 gram
- Sheet geripis
- Sheet sering nyangkut di stopper
- BS book basah
- Tumpukan book tidak rata
- Book tidak tercutting di sisi operator

---

## 9.2 Line 20 P4

### Temuan

**Tango 2000 LS:** %TK sesuai dengan estimasi.

---

## 9.3 Line 20 P3

### Temuan

**Tango 7000 LS:** %TK under dari estimasi.

---

## 9.4 Line 21 P4

### Temuan

**Tango 2000 BS** tidak ada di estimasi, tetapi ratio TK tinggi.

### Penyebab

- MP tidak stabil
- MP26 kemasan kurang kuat
- MP04 kemasan ngejump
- Produksi dilakukan untuk menghabiskan bahan kemas allu
- Produksi hanya berjalan selama 3 shift

---

## 9.5 Line 22 P4

### Temuan

**Tango 2000 LS** tidak ada estimasi pada P4 di Line 22.

### Catatan

Ini penting untuk dianalisa karena item aktual muncul di produksi, tetapi tidak masuk estimasi awal. Dampaknya bisa masuk ke deviasi:

- Ratio TK
- Efisiensi line
- Output aktual vs rencana
- Interpretasi OEE
- Perbandingan realisasi terhadap RP

---

## 9.6 Line 24 P3

### Temuan

**Tango 7000 LS:** %TK over dari estimasi.

### Penyebab

Ada kesalahan estimasi awal bulan pada jumlah karton, sehingga jumlah karton over dari kapasitas.

---

## 9.7 Line 24 P4

### Temuan 1

**Tango 500** tidak ada pada estimasi P4.

### Temuan 2

**Tango 7000 LS** tidak ada estimasi pada P4, tetapi ratio TK masih tinggi.

---

# 10. Temuan Penting

## 10.1 Line dengan OEE Rendah

Line yang perlu perhatian utama:

| Prioritas | Line | OEE | Alasan |
|---|---|---:|---|
| 1 | Line 23 | 51.92% | OEE terendah, MP02 dominan trouble |
| 2 | Line 22 | 55.20% | OEE rendah, analisa BS bahan baku masih kosong |
| 3 | Line 9 | 60.39% | Downtime tersebar di banyak area |
| 4 | Line 24 | 60.67% | Masalah campuran MP, oven, adonan, electrical |

---

## 10.2 Mesin / Area yang Sering Muncul

Beberapa area yang sering muncul sebagai penyebab loss:

- MP02
- MP04
- MP26
- MP48
- MP49
- MP66
- Oven
- Roundbelt take off
- Roundbelt infeed TBK
- Spreading
- Coding
- Cutting

---

## 10.3 Pola Masalah Berulang

Masalah yang berulang di beberapa line:

1. Roundbelt putus
2. Center seal tidak stabil
3. End seal luka / kurang kuat
4. Idling jaw berubah
5. Kemasan meleset
6. Produk berantakan di transfer / conveyor / loadermill
7. Sensor atau safety switch fault
8. Servo / electrical fault
9. Adonan tidak stabil
10. Sheet geripis atau tidak rata

---

# 11. Catatan Audit Dokumen

## 11.1 Kelebihan

- Struktur AS IS, Analisa & Evaluasi, TO BE sudah bagus.
- Data downtime cukup detail.
- Ada hubungan antara stop oven, kendala, loss output, dan corrective action.
- Beberapa line sudah memiliki analisa cukup kuat, terutama BS bahan kemas Line 22, 23, dan 24.
- Bagian MPP membantu menjelaskan deviasi aktual terhadap estimasi.

## 11.2 Kekurangan

- Banyak preventive action masih kosong atau terlalu umum.
- Beberapa slide analisa BS bahan baku masih kosong, terutama Line 22.
- Beberapa corrective action masih berupa tindakan setting tanpa akar masalah yang eksplisit.
- Belum ada prioritas improvement berdasarkan loss terbesar.
- Belum ada Pareto downtime atau Pareto loss output.
- Belum ada klasifikasi masalah berdasarkan mechanical, electrical, process, material, dan man power.
- Beberapa data MPP masih menggantung, contohnya Line 24 P4 Tango 7000 LS.

---

# 12. Rekomendasi Format Improvement

Untuk membuat analisa lebih tajam, setiap line sebaiknya memakai format berikut:

## Format Analisa Line

### AS IS

- OEE:
- BS:
- Downtime:
- Loss output:
- Masalah dominan:

### Root Cause

- Mechanical:
- Electrical:
- Process:
- Material:
- Man power:

### Corrective Action

- Tindakan yang sudah dilakukan
- Status tindakan
- Tanggal penyelesaian

### Preventive Action

- Checklist sebelum start
- PM khusus
- Standard setting
- Trial running
- PIC
- Frekuensi pengecekan

### Target TO BE

- Target OEE:
- Target BS:
- Target downtime:
- Target loss output:
- Target repeat problem:

---

# 13. Fokus Khusus Line 22

Line 22 layak dijadikan fokus lanjutan karena:

1. OEE Line 22 hanya 55.20%.
2. BS bahan baku Line 22 sebesar 13.30%.
3. Analisa BS bahan baku Line 22 masih kosong.
4. BS bahan kemas Line 22 cukup detail dan menunjukkan masalah pada MP49, MP48, dan MP04.
5. MPP Line 22 menunjukkan Tango 2000 LS tidak ada estimasi P4, tetapi muncul di aktual.
6. Ada indikasi masalah tidak hanya berasal dari downtime, tetapi juga dari perencanaan, performance, quality, dan stabilitas MP.

---

# 14. Kesimpulan Sementara

Dokumen Weekly PRD WF PDN P2 Mei 2026 menunjukkan bahwa performa produksi dipengaruhi oleh kombinasi downtime mesin, ketidakstabilan proses, defect bahan baku, defect bahan kemas, dan deviasi antara estimasi dengan aktual produksi.

Line yang paling perlu diprioritaskan adalah Line 23, Line 22, Line 9, dan Line 24. Line 23 memiliki OEE paling rendah karena dominasi trouble MP02. Line 22 menarik untuk dianalisa lebih lanjut karena OEE rendah, BS bahan baku cukup tinggi, dan terdapat gap estimasi MPP terhadap aktual produksi.

Fokus improvement sebaiknya tidak hanya pada corrective action setelah trouble terjadi, tetapi pada preventive action yang lebih spesifik, berbasis checklist, standard setting, inspeksi komponen kritis, dan validasi trial running sebelum start produksi.