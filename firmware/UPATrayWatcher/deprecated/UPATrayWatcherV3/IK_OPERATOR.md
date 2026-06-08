# Instruksi Kerja Operator Produksi

| Dokumen | Keterangan |
| --- | --- |
| No. Dokumen | IK/OT-UPA/TRAY-WATCHER/V2/OPR |
| Nama Alat | UPA Tray Watcher V2 |
| Area Penggunaan | Area produksi wafer tango |
| Pengguna | Operator produksi |
| Tujuan | Memastikan tray wafer diproses tepat waktu dan mencegah produk melempem/ayem |

## 1. Tujuan

Instruksi kerja ini digunakan oleh operator produksi untuk menjalankan alur kerja tray wafer tango dengan bantuan alat UPA Tray Watcher V2.

Alat ini memantau posisi tray di dua titik, yaitu S1 dan S2. Jika tray terlalu lama berada di proses, buzzer akan memberi warning bertahap. Jika waktu tray sudah melewati batas 12 menit, produk harus dinyatakan defect karena wafer berisiko melempem/ayem dan tidak sesuai standar mutu.

## 2. Komponen Yang Dilihat Operator

| Komponen | Fungsi |
| --- | --- |
| Sensor S1 | Mendeteksi tray saat masuk proses |
| Sensor S2 | Mendeteksi tray saat pindah ke proses berikutnya |
| Buzzer | Memberi tanda suara warning dan alarm |

Operator tidak perlu mengatur kabel, program, sensor, atau parameter alat. Jika ada masalah teknis, laporkan ke teknisi atau supervisor.

## 3. Alur Kerja Normal

```text
          TRAY MASUK
              │
              ▼
        ┌───────────┐
        │    S1     │
        │ Timer ON  │
        └─────┬─────┘
              │
              │ Tray dipindah
              ▼
        ┌───────────┐
        │    S2     │
        │Timer lanjut│
        └─────┬─────┘
              │
              │ Tray keluar
              ▼
        ┌───────────┐
        │  SELESAI  │
        │Timer reset│
        └───────────┘
```

Prinsip utama:

| Kondisi | Arti |
| --- | --- |
| Tray masuk S1 | Timer mulai menghitung |
| Tray pindah dari S1 ke S2 | Timer tetap lanjut, tidak mulai ulang |
| Tray keluar dari S2 | Timer selesai dan reset |
| Tray lebih dari 12 menit | Produk defect |

## 4. Arti Bunyi Buzzer

Preset produksi menggunakan batas waktu 12 menit.

| Bunyi Buzzer | Waktu Tray | Arti | Tindakan Operator |
| --- | --- | --- | --- |
| 1 beep lalu diam | 7 menit | Warning awal | Perhatikan tray dan percepat proses |
| 2 beep lalu diam | 8 menit | Warning kedua | Siapkan perpindahan tray |
| 3 beep lalu diam | 9 menit | Warning ketiga | Segera pindahkan tray |
| 4 beep lalu diam | 10 menit | Warning keempat | Pindahkan tray secepatnya |
| 5 beep lalu diam | 11 menit | Warning terakhir | Tray harus segera selesai sebelum 12 menit |
| Alarm berulang pola S1 | Lebih dari 12 menit di S1 | Produk defect | Pisahkan tray sebagai defect dan laporkan |
| Alarm berulang pola S2 | Lebih dari 12 menit di S2 | Produk defect | Pisahkan tray sebagai defect dan laporkan |
| Alarm berulang pola gabungan | S1 dan S2 sama-sama timeout | Dua tray defect | Pisahkan kedua tray dan laporkan |

## 5. Status Produk

| Waktu Sejak Tray Masuk S1 | Status Produk | Tindakan |
| --- | --- | --- |
| Kurang dari 7 menit | Normal | Lanjutkan proses |
| 7 sampai 11 menit | Warning | Percepat proses |
| Mendekati 12 menit | Kritis | Prioritaskan tray tersebut |
| Lebih dari 12 menit | Defect | Pisahkan produk, jangan lanjut sebagai produk OK |

Jika alarm timeout sudah aktif, produk dianggap tidak sesuai standar karena wafer tango berisiko melempem/ayem. Produk tersebut tidak boleh dicampur kembali dengan produk OK.

## 6. Prosedur Sebelum Produksi

1. Pastikan area sekitar sensor S1 dan S2 bersih dari tray, tangan, alat bantu, atau benda lain.
2. Pastikan buzzer tidak tertutup benda.
3. Pastikan jalur tray dari S1 ke S2 tidak terhalang.
4. Jika alat sudah menyala dan tidak ada alarm, proses boleh dimulai.
5. Jika buzzer menyala terus sebelum produksi dimulai, laporkan ke supervisor atau teknisi.

## 7. Prosedur Saat Produksi

1. Letakkan tray di area S1 sesuai posisi kerja yang benar.
2. Timer akan mulai otomatis saat tray terdeteksi di S1.
3. Jalankan proses sesuai standar produksi.
4. Jika terdengar warning, segera percepat proses tray tersebut.
5. Pindahkan tray dari S1 ke S2 sebelum mencapai batas 12 menit.
6. Saat tray pindah ke S2, timer tetap lanjut dari waktu awal di S1.
7. Keluarkan tray dari S2 setelah proses selesai.
8. Pastikan tidak ada tray tertinggal di area sensor.

## 8. Prosedur Saat Warning

Jika buzzer berbunyi 1 sampai 5 beep lalu berhenti, lakukan langkah berikut:

1. Jangan panik, warning berarti tray belum timeout.
2. Cari tray yang sedang berada di S1 atau S2.
3. Percepat proses tray tersebut.
4. Jika tray masih bisa diproses sebelum 12 menit, lanjutkan proses normal.
5. Jika warning terakhir sudah berbunyi, prioritaskan tray tersebut sebelum pekerjaan lain.

## 9. Prosedur Saat Alarm Timeout

Jika buzzer berbunyi berulang dan tidak berhenti, lakukan langkah berikut:

1. Hentikan penambahan tray baru sementara waktu.
2. Cari tray yang menyebabkan alarm di area S1 atau S2.
3. Keluarkan tray dari area sensor.
4. Pisahkan tray tersebut sebagai produk defect.
5. Jangan campur tray defect dengan produk OK.
6. Laporkan kejadian ke supervisor.
7. Catat jumlah tray defect sesuai prosedur pencatatan produksi.
8. Jika buzzer tetap menyala padahal tray sudah dikeluarkan, laporkan ke teknisi.

## 10. Kondisi Dua Tray

Alat dapat mendeteksi dua tray secara berurutan.

```text
Tray A berada di S2
Tray B masuk ke S1

        ┌───────────┐      ┌───────────┐
        │ S1: Tray B│ ───▶ │ S2: Tray A│
        └───────────┘      └───────────┘
```

Jika dua tray aktif bersamaan:

1. Perhatikan bunyi buzzer.
2. Prioritaskan tray yang sudah mendekati timeout.
3. Jika alarm gabungan berbunyi, kedua tray harus dipisahkan sebagai defect.
4. Laporkan kondisi ke supervisor.

## 11. Yang Tidak Boleh Dilakukan

| Larangan | Alasan |
| --- | --- |
| Menutup sensor dengan tangan, kain, atau alat | Sensor bisa membaca tray palsu |
| Menggeser posisi sensor | Pembacaan tray bisa salah |
| Mematikan power saat alarm aktif | Data kondisi tray bisa hilang |
| Mengabaikan warning 7 sampai 11 menit | Tray bisa melewati batas 12 menit |
| Menggabungkan tray timeout dengan produk OK | Produk defect bisa tercampur |
| Membuka kabel, relay, atau box alat | Hanya boleh dilakukan teknisi |

## 12. Troubleshooting Sederhana Untuk Operator

| Masalah | Kemungkinan Penyebab | Tindakan Operator |
| --- | --- | --- |
| Buzzer berbunyi padahal tidak ada tray | Ada benda menghalangi sensor | Bersihkan area S1 dan S2 |
| Buzzer tetap berbunyi setelah tray keluar | Sensor masih terhalang atau alat error | Cek area sensor, lalu laporkan teknisi |
| Tray tidak terdeteksi | Posisi tray kurang tepat | Posisikan tray sesuai jalur kerja |
| Warning sering muncul | Proses terlalu lama | Laporkan ke supervisor untuk evaluasi alur kerja |
| Alat mati total | Power bermasalah | Laporkan ke teknisi |

## 13. Ringkasan Cepat Operator

```text
Tray masuk S1  → timer mulai
Tray pindah S2 → timer lanjut
Tray keluar S2 → timer selesai

7 menit  → 1 beep, percepat
8 menit  → 2 beep, percepat
9 menit  → 3 beep, segera pindahkan
10 menit → 4 beep, prioritas tinggi
11 menit → 5 beep, sangat kritis
12 menit → alarm, produk defect
```

Aturan utama: jika tray sudah lebih dari 12 menit, produk harus dipisahkan sebagai defect karena wafer tango berisiko melempem/ayem.
