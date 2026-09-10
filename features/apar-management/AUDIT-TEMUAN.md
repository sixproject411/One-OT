# Audit Temuan APAR Management

Tanggal: 9 September 2026. Bahasa mudah. Centang = sudah diperbaiki + terverifikasi.

## 1. Critical (selesai semua)

| No | Masalah | Akibat | Status |
|----|---------|--------|--------|
| C1 | Telat < 24 jam tampil "segera jatuh tempo" | Hilang dari daftar terlambat | [x] |
| C2 | Dialog ubah laporan & temuan crash saat dibuka | Form tak bisa dibuka | [x] |
| C3 | Hitung ringkasan baca di luar transaksi | Angka meleset saat barengan (residual sempit, SDK larang query dalam tx) | [x] |
| C4 | Hapus aktivitas ikut hapus temuan tertutup | Jejak audit hilang | [x] ditolak bila closed |
| C5 | Query di dalam transaksi temuan | Data basi saat retry | [x] hoist keluar tx |
| C6 | Ubah temuan tanpa cek area/aset | Temuan nyangkut area nonaktif | [x] |
| C7 | Hapus aset yatimkan temuan terbuka | Temuan tak bisa ditutup selamanya | [x] ditolak bila open > 0 |
| C8 | Hapus temuan tertutup | Jejak audit hilang | [x] ditolak bila closed |
| C9 | Hapus temuan sisakan event N.OK | Kartu N.OK nyala padahal open 0 (by-design, riwayat benar) | [x] by-design |
| C10 | Ubah event sentuh temuan tertutup | Temuan tertutup ditulis ulang | [x] ditolak bila closed |
| C11 | PSI kosong ditolak | Inspeksi CO2 tak bisa simpan | [x] default undefined |

## 2. Rules Firestore (selesai, sudah deploy)

| No | Masalah | Perbaikan |
|----|---------|-----------|
| R1 | Rules terbuka penuh | Kunci per-role path APAR + users |
| R2 | Daftar langsung jadi admin | Create users wajib `role == 'user'` |
| R3 | Temuan palsu atas nama orang | Create wajib `openedBy == uid` |
| R4 | Event audit palsu | Non-admin create hanya inspection/report |
| R5 | Laporan diambil alih | Author-update: actor frozen + whitelist field |
| R6 | Ubah temuan orang denied | Tombol Edit hanya milik/admin; edit admin tak timpa actor |
| R7 | Transaksi user mati (asset tulis admin-only) | Non-admin boleh update 8 field ringkasan |
| R8 | Seeder actor fake | Actor = uid admin sign-in |

## 3. Residual jujur (tanpa fix murah)

- Nilai ringkasan asset bisa dipalsukan manual (rules cek nama field, bukan nilai). Jejak event pembanding.
- Cek-vs-transaksi area guard bisa disalip (batas SDK).
- RTDB, Storage, koleksi non-APAR tetap terbuka (tahap berikut).
- Nilai ringkasan = hitung ulang client-side, bukan server.
