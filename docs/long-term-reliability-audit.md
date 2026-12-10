# Audit Reliabilitas Jangka Panjang (1 Tahun – Selamanya)

Tanggal audit: 10 Desember 2026  
Cakupan: **Power Monitoring** (firmware ESP32, web app, Firebase) dan **Input Laporan Teknik** (web app, Firestore, Supabase Storage, Google Sheets/Drive sync, cron).

---

## Ringkasan Eksekutif

| Modul | Temuan Kritis | Estimasi Waktu Masalah Muncul |
| :--- | :--- | :--- |
| **Power Monitoring** | 6 Kritis · 9 Tinggi · 8 Sedang | **Sudah terjadi** (presisi `float` 0,5 kWh pada `UPA-PWR-002` & cron hapus baseline tengah malam) dan **Hari ke-25** (bug `millis()` reconnect WiFi) |
| **Input Laporan Teknik** | 4 Kritis · 5 Tinggi · 4 Sedang | **18 hari – 6 bulan** (crash 100% saat arsip foto pertama di 680 MB, deadlock scan 5.000 dokumen, hapus data saat rebuild >1.000 doc, full-scan "Semua waktu") |

---

## BAGIAN 1: Power Monitoring

### A. Temuan Kritis
1. **Presisi 32-bit `float` memotong kWh kumulatif (`energy`, `energyLwbp`, `energyWbp`)**
   - File: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/UPAPowerMonitorV1.ino`, `PowerMeterDecoders.h`, `HistoryPolicy.h`.
   - Di 5,73 juta kWh (`UPA-PWR-002`), step `float` sudah `0,5 kWh`; di 8,38 juta kWh menjadi `1,0 kWh`; di 16,77 juta kWh menjadi `2,0 kWh`.
   - Solusi: ubah ke `double` (64-bit).
2. **Bug `millis()` hari ke-24,85 mematikan reconnect WiFi permanen**
   - File: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`.
   - `nextWifiAttemptAt` tidak di-reset saat WiFi putus; setelah 24,85 hari uptime, `static_cast<long>(now - nextWifiAttemptAt) >= 0` menjadi `false` hingga 24,85 hari berikutnya dan tidak diselamatkan watchdog.
   - Solusi: reset `nextWifiAttemptAt = now` saat disconnect + tambah reboot jika WiFi putus >30 menit.
3. **Cron pembersihan `history` tengah malam menghapus baseline 23.00 WIB & bocor untuk slave sekunder**
   - File: `vercel.json`, `lib/power-history-cleanup.ts`, `features/power-monitoring/data/history-firestore.ts`.
   - Cron 00:00 WIB menghapus snapshot 23:00 kemarin (energi hari ini `0,00` di 00:00–01:00 dan konsumsi jam 23–24 hilang). `collection("devices").get()` melewati *phantom parent* slave sekunder (harus `.listDocuments()`).
4. **Alokasi heap `String` di setiap tick `loop()` ESP32**
   - File: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/FirestoreHistory.ino`.
   - `servicePowerHistory()` & `servicePowerDailyHistory()` mengalokasikan 5 heap `String` per tick (~100 juta+/hari) → fragmentasi RAM.
   - Solusi: throttle 1×/detik + buffer `char[]` statis.
5. **Konflik NVS `initDeviceIdentity()` vs `initNetworkConfig()` menghapus `deviceId` tiap boot**
   - File: `UPAPowerMonitorV1.ino`, `NetworkFirebase.ino`.
   - Menghapus `deviceId` di NVS setiap boot → aus flash NVS dan unit baru akan balik ke `UPA-PWR-001` saat Cloud OTA.
6. **Aturan keamanan Firebase terbuka publik (`true/true`)**
   - File: `firebase/database.rules.json`, `firebase/firestore.rules`, `Ota.ino`.
   - Solusi: kunci rules minimal `auth != null` + admin-only untuk write sensitif.

### B. Temuan Tinggi & Kekurangan Fitur
- **Kuota Free Tier Firebase (Spark)**: poll `/control` tiap 5 detik (ubah ke 30–60 detik), `DAILY_HISTORY_BASELINE_CANDIDATE_LIMIT = 10` (ubah ke 2), dan lazy-load tab history di detail device.
- **Grafik "Tren daya" Overview**: penjumlahan antar meter mensyaratkan milidetik identik (`chart-data.ts`) → harus bucket per jam.
- **Data bulan lalu & Export CSV**: `dailyHistory` terkunci di bulan berjalan, belum ada kolom delta kWh dan export CSV/Excel.
- **Tarif ganda LWBP & WBP**: setting tarif masih 1 harga tunggal (`tariff-dialog.tsx`).
- **UI slave sekunder**: tombol Runtime Config & Reboot menggantung di `UPA-PWR-002`/`003`; `meterModel` slave PM5500 tertulis `PM5330`.
- **OTA hang & NVS `putString("")`**: `Ota.ino` bisa hang jika TCP stream macet (`available() == 0`), dan `putString("", ...)` selalu gagal cek `> 0`.
- **Retry storm 15 detik & `resetHistory`/`crashLog` tanpa cleanup**.

---

## BAGIAN 2: Input Laporan Teknik

### Proyeksi Data
- Batch meteran membuat 47 dokumen/putaran (Gas 14 + Listrik 25 + Air 8) + LKM/PM/LKT (~8–15/hari).
- 1 tahun: **20.075 – 56.940 dok** | 3 tahun: **60.225 – 170.820 dok** | 5 tahun: **100.375 – 284.700 dok**.

### A. Temuan Kritis
1. **Storage Retention PASTI crash 100% di arsip pertama (680 MB / 85%)**
   - File: `features/input-laporan-teknik/data/storage-retention.ts:348-409`.
   - Menghapus 250 foto dari Supabase dulu, lalu menulis `archivedAt: FieldValue.serverTimestamp()` di dalam array `attachments` → selalu throw error di `@google-cloud/firestore`. Foto hilang ("Foto tidak tersedia"), cron infinite loop, dan saat tembus 95% seluruh upload foto terblokir permanen.
   - Solusi: ganti `FieldValue.serverTimestamp()` → `Timestamp.now()`.
2. **Deadlock scan `MAX_SCAN_DOCS = 5000` di retensi storage**
   - File: `features/input-laporan-teknik/data/storage-retention.ts:19-329`.
   - Memindai dokumen meteran tanpa foto juga. Setelah 5.000 dokumen (~91 hari), scanner berhenti di dokumen ke-5.000 dan buta terhadap dokumen baru → bucket Supabase 1 GB penuh diam-diam.
   - Solusi: tambah field terindeks `hasHotAttachments: true`.
3. **Tombol "Semua waktu" di Riwayat Mesin memicu full collection scan tanpa `limit()`**
   - File: `features/input-laporan-teknik/data/machine-history-firestore.ts:26-43`, `machine-history-page.tsx`.
   - 1 klik = 20k–57k reads (tahun 1) hingga 100k–285k reads (tahun 5) → jebol kuota Spark & hang/crash browser.
   - Solusi: filter di server (`recordType in ["lkm", "pm"]` + rentang tanggal) + paginasi.
4. **Google Sheets full-tab read & rewrite tiap simpan + Rebuild menghapus data >1.000 dok**
   - File: `lib/google/laporan-teknik-sync.ts`, `app/api/laporan-teknik/sync/route.ts`, `scripts/rebuild-laporan-teknik-sheet.ts`.
   - Full rewrite menabrak batas payload 10 MB Google Sheets API & timeout 60s Vercel. API `?mode=rebuild` menghapus Sheet lalu hanya tulis `limit(1000)` (~18 hari data). `clearSheetData` mentok `A1:ZZ10000`.
   - Solusi: append/update per baris atau rotasi tab per tahun (`2026`, `2027`, dst.) + hapus batas 1.000/10.000.

### B. Temuan Tinggi & Sedang
- **Cron sync starvation & read burn**: `.where("syncStatus", "in", ["not_synced", "failed"]).limit(200)` tanpa urutan → >200 laporan gagal membuat laporan baru macet & bakar 28.800 reads/hari.
- **Kuota Google Drive 15 GB** penuh dalam 2–4 tahun → memblokir retensi & upload foto.
- **Race condition sync vs edit & lock release tidak cek `owner`**; edit `water-meter` menghapus field `ph` dan `debit`.
- **Batch meteran**: retry setelah putus jaringan menduplikasi baris; `limit(150)` menghilangkan baseline setelah 2–6 hari libur; tidak mendukung ganti/rollover meter (`usage < 0` ditolak).
- **Dashboard 50-doc window**: filter hanya sisi client atas 50 dokumen terbaru (tersapu dalam 1 hari oleh batch meteran).
- **Inkonsistensi timezone (Local vs WIB) & cutoff Shift 3 (00:00–05:59)**; orphan subkoleksi `logs` & file Supabase; state `selectedReport` basi.

---

## Roadmap Perbaikan

### Gelombang 1 (Prioritas Mendesak)
- **Input Laporan Teknik**: fix `Timestamp.now()` di `storage-retention.ts`, index `hasHotAttachments`, hapus `limit(1000)`/`A1:ZZ10000` di rebuild Sheet, dan filter server + paginasi di Riwayat Mesin.
- **Power Monitoring**: firmware `v1.2.0` (`double` kWh, fix `millis()` 24,85 hari, hapus heap churn `loop()`, hapus `powerPrefs.remove("deviceId")`, timeout OTA), fix cron cleanup (`listDocuments()` + simpan ≥2 hari), dan kunci Firebase rules.

### Gelombang 2 (Skalabilitas 1–5 Tahun & Fitur)
- **Power Monitoring**: hemat kuota Spark (`/control` 30s, baseline limit 2), fix grafik Tren daya (bucket jam), pemilih bulan + delta kWh + export CSV, tarif ganda LWBP/WBP, rapikan UI slave sekunder.
- **Input Laporan Teknik**: sync Sheet append/update atau rotasi tahunan, `meter_latest` per lokasi + fitur reset meter + batch idempoten, filter server Dashboard, standarisasi WIB, fix edit `ph`/`debit`.
