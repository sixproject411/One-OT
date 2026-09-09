# Audit Temuan APAR Management

Tanggal: 8 September 2026
Cara cek: baca semua file kode di folder ini + verifikasi tiap baris.
Status: **Critical selesai. Major selesai. Minor belum.**

---

## 1. Temuan Critical (wajib duluan)

| No | Masalah (bahasa mudah) | Lokasi | Akibat |
|----|------------------------|--------|--------|
| C1 | APAR yang telat kurang dari 1 hari tampil "segera jatuh tempo", bukan "terlambat" | `model/derived-status.ts:14` | APAR telat hilang dari daftar terlambat + KPI salah |
| C2 | Dialog "Ubah laporan" dan "Ubah temuan" crash saat dibuka | `ui/event-edit-dialog.tsx:54`, `ui/finding-edit-dialog.tsx:33` | Form tidak bisa dibuka sama sekali |
| C3 | Hitung ulang ringkasan baca data di luar transaksi | `data/events-firestore.ts` (pre-read + `transaction.get`) | Angka "temuan terbuka" bisa meleset bila dua orang simpan barengan (risiko sisa: kecil, SDK larang query dalam tx) |
| C4 | Hapus aktivitas ikut hapus temuan yang sudah ditutup | `data/events-firestore.ts` (`assertEventDeletable`) | Jejak audit hilang permanen |
| C5 | Hitung ulang temuan baca di dalam transaksi | `data/findings-firestore.ts` (pre-read + `transaction.get`) | Retry pakai data basi, ringkasan salah permanen |
| C6 | Ubah temuan tanpa cek area/aset aktif | `data/findings-firestore.ts` (cek config + status) | Temuan nyangkut area nonaktif |
| C7 | Hapus APAR yatimkan temuan terbuka | `data/assets-firestore.ts` (tolak bila open > 0) | Temuan tak bisa ditutup selamanya |
| C8 | Hapus temuan tertutup lolos | `data/findings-firestore.ts` (tolak bila closed) | Jejak audit hilang via jalur hapus |
| C10 | Ubah aktivitas tembak temuan tertutup | `data/events-firestore.ts` (tolak bila linked closed) | Audit hancur via jalur ubah |
| C11 | PSI kosong tolak submit inspeksi | `ui/inspection-form.tsx` (default undefined) | Alur lapangan CO2 macet |

Checklist Critical:

- [x] C1: telat < 24 jam tampil "terlambat"
- [x] C2: dialog ubah laporan & temuan bisa dibuka
- [x] C3: hitung ringkasan atomik / tidak drift
- [x] C4: temuan tertutup tidak ikut terhapus
- [x] C5: query temuan keluar transaksi
- [x] C6: ubah temuan cek area/aset aktif
- [x] C7: hapus APAR tolak bila temuan terbuka
- [x] C8: hapus temuan tertutup ditolak
- [x] C10: ubah aktivitas temuan closed ditolak
- [x] C11: PSI kosong bisa submit
- [x] C9: hapus temuan vs event N.OK yatim (by design: result historis tetap, findingId dibersihkan)

---

## 2. Temuan Major (penting, setelah critical)

| No | Masalah (bahasa mudah) | Lokasi | Akibat |
|----|------------------------|--------|--------|
| M1 | Cek "area masih dipakai" jalan sebelum transaksi, bisa disalip | `data/area-config-firestore.ts:52-57` | Area nonaktif padahal baru dipakai aset |
| M2 | Cek di atas hanya lihat 300 aset pertama | `data/area-config-firestore.ts:53` | Aset ke-301 lolos cek |
| M3 | Hapus APAR hanya sembunyikan tombol dari non-admin, handler tidak cek | `ui/asset-detail-sheet.tsx:80-84` (tombol di `:137-141`) | Non-admin bisa hapus bila panggil langsung |
| M4 | Dialog konfirmasi status tidak tertutup setelah sukses | `ui/asset-detail-sheet.tsx:63-78` | Dialog nyangkut di layar |
| M5 | Ganti data aset me-reset dropdown + tutup dialog sendiri | `ui/asset-detail-sheet.tsx:56-61` | Ketikan/pilihan hilang saat data update |
| M6 | Form laporan tidak cek area aktif (inspeksi & relokasi cek) | `data/events-firestore.ts:245-248` | Laporan masuk area nonaktif |
| M7 | APAR Powder selalu hijau "V" bila ada inspeksi, walau N.OK | `data/rekap-excel.ts:59` | Export bohong |
| M8 | Tgl Exp kosong tapi rumus tetap ditulis → tanggal 1899/negatif | `data/rekap-excel.ts:183-185` | Angka ngaco di Excel |
| M9 | Isi kolom Excel ditempel by posisi tanpa pengaman | `data/rekap-excel.ts:180-181` | Tambah kolom = data geser diam-diam |
| M10 | Nama area > 31 karakter / berisi `:*?[]` bikin export error | `data/rekap-excel.ts` + `model/schema.ts:10` | Download gagal |
| M11 | Ketikan di form kehapus saat data update dari server | `ui/inspection-form.tsx:52-54`, `ui/report-form.tsx:29`, `ui/relocation-form.tsx:25`, `ui/asset-form-dialog.tsx:77-81` | Input hilang saat ngetik |
| M12 | Edit data area nonaktif: pilihan tampil kosong, gagal saat simpan | `ui/inspection-form.tsx:87`, `ui/report-form.tsx:34`, `ui/relocation-form.tsx:30` | Bingung, dikira rusak |
| M13 | Cek "maksimal 2 desimal" pakai float, input valid tertentu ditolak | `model/schema.ts:14-20` | Berat valid ditolak form |
| M14 | Jendela print dibuka setelah proses async → diblokir browser | `data/qr.ts:671` | Print massal gagal diam-diam |
| M15 | Daftar potong 300 diam-diam tanpa pagination | `data/*-firestore.ts` (langganan `limit`) | Data > 300 hilang dari layar |
| M16 | Path file template hardcode + spasi ganda, tanpa pesan error jelas | `data/recap-template.ts` | File hilang/rename → download 500 misterius |

Checklist Major:

- [x] M1: cek area vs transaksi aman
- [x] M2: cek mencakup semua aset
- [x] M3: hapus cek admin di handler
- [x] M4: dialog status tertutup setelah sukses
- [x] M5: tidak reset sendiri saat data update
- [x] M6: laporan cek area aktif
- [x] M7: hijau Powder ikut hasil asli
- [x] M8: rumus hanya bila expiry ada
- [x] M9: mapping kolom aman
- [x] M10: nama area aneh tidak bikin export error
- [x] M11: ketikan tidak kehapus
- [x] M12: area nonaktif tetap bisa diedit
- [x] M13: desimal valid diterima
- [x] M14: print tidak diblokir browser
- [x] M15: pagination + filter penuh
- [x] M16: path template stabil

---

## 3. Temuan Minor (rapikan belakangan)

| No | Masalah (bahasa mudah) | Lokasi |
|----|------------------------|--------|
| N1 | Daftar temuan terbaru ambil 8 tanpa urut (aman hari ini, rapuh) | `model/overview.ts:41` |
| N2 | Detail APAR basi setelah submit, harus tutup-buka dulu | `ui/apar-public-client.tsx:41-52` |
| N3 | Tambah area tanpa trim di client (server sudah trim) | `ui/area-config-tab.tsx:222` |
| N4 | Path QR tanpa jangkar akhir (risiko rendah: hanya ambil ID) | `lib/parse-scanned.ts:7` |
| N5 | Expired < 24 jam label "hari ini" (status benar, label kasar) | `model/expiry.ts:20` |
| N6 | Hitung tahun-bulan-hari bisa meleset di tanggal tepi | `model/expiry.ts:41-43` |
| N7 | Dialog edit event/temuan & form aset bisa ditutup saat menyimpan | `ui/event-edit-dialog.tsx:46,54`, `ui/finding-edit-dialog.tsx:33`, `ui/asset-form-dialog.tsx:105` |

Checklist Minor:

- [x] N1: urutkan sebelum ambil 8
- [x] N2: refresh detail setelah submit
- [x] N3: trim di client
- [x] N4: jangkar path QR
- [x] N5: label expired presisi
- [x] N6: hitung YMD tepi benar
- [x] N7: kunci dialog saat menyimpan

---

## 4. Risiko tertunda (dulu disepakati, belum ditangani)

| No | Risiko | Catatan |
|----|--------|---------|
| R1 | Dua area beda kapitalisasi (`Area Luar` vs `area luar`) tabrakan di Excel | Tidak ada di data Agustus (11 sheet unik). Penanganan: tolak nama clash case-insensitive saat buat area |

Checklist Risiko:

- [ ] R1: validasi clash case-insensitive
