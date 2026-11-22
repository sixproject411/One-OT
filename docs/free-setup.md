# Setup Gratis (Tanpa Blaze)

Panduan ini untuk menjalankan OT-UPA-Insight dengan kuota gratis (Spark + layanan gratis eksternal).

## 1. Firebase (Spark)
- Buat/ gunakan project Firebase Anda.
- Deploy rules:
  ```bash
  firebase deploy --only firestore,database --project <project-id>
  ```
- Isi `.env.local` dari `firebase apps:sdkconfig web ...`.

## 2. Supabase Storage (gratis) untuk lampiran daily report, laporan teknik, dan OTA firmware
1. Buat project gratis di https://supabase.com.
2. Storage → New bucket → `daily-reports` (public) dan `firmware` (public). Foto Input Laporan Teknik juga disimpan di bucket `daily-reports`, pada path `projects/input-laporan-teknik/reports/{reportId}/attachments/`.
3. SQL Editor → jalankan:
   ```sql
   create policy "anon upload" on storage.objects for insert to anon with check (bucket_id = 'daily-reports');
   create policy "anon read" on storage.objects for select to anon using (bucket_id = 'daily-reports');
   create policy "anon delete" on storage.objects for delete to anon using (bucket_id = 'daily-reports');

   create policy "firmware anon insert" on storage.objects for insert to anon with check (bucket_id = 'firmware');
   create policy "firmware anon select" on storage.objects for select to anon using (bucket_id = 'firmware');
   create policy "firmware anon update" on storage.objects for update to anon using (bucket_id = 'firmware') with check (bucket_id = 'firmware');
   create policy "firmware anon delete" on storage.objects for delete to anon using (bucket_id = 'firmware');
   ```
4. Isi env:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=daily-reports
   NEXT_PUBLIC_SUPABASE_FIRMWARE_BUCKET=firmware
   ```

## 3. Cron cleanup (gratis)
Endpoint: `/api/cron/cleanup-power-history`

Sudah dikonfigurasi otomatis di `.env.local`:
- `CRON_SECRET=...`
- `FIREBASE_SERVICE_ACCOUNT_KEY=...` (service account default Firebase Admin SDK)

Untuk production/hosting, salin kedua nilai ini ke environment variables hosting Anda.

### Vercel Cron (utama)
`vercel.json` sudah berisi jadwal harian `0 17 * * *` (UTC) = **00:00 WIB**. Vercel mengirim
header `Authorization: Bearer <CRON_SECRET>` otomatis, dan endpoint menerimanya.

Tidak perlu layanan cron eksternal jika deploy di Vercel.

### cron-job.org (opsional)
Jika tidak memakai Vercel Cron, jadwalkan cron-job.org memanggil:
```
https://domain-anda/api/cron/cleanup-power-history?secret=<CRON_SECRET>
```
setiap hari pukul 00:00 WIB.

## 4. Auto-sync Sheet Laporan Teknik (gratis)

Laporan teknik tidak langsung masuk Sheet saat dicatat. Sinkron terjadi otomatis
**10 menit setelah laporan terakhir masuk**; jika ada laporan baru dalam 10 menit,
hitungan mundur direset dari laporan paling akhir. Laporan yang gagal dicoba lagi
setelah **30 menit**.

Setup sekali:

1. Buka Apps Script project untuk web app Drive
   (`scripts/apps-script/laporan-teknik-drive-upload.gs`).
2. Project Settings → Script Properties, tambahkan:
   - `SYNC_ENDPOINT` = `https://one-ot.vercel.app/api/cron/sync-laporan-teknik`
   - `CRON_SECRET` = sama dengan `CRON_SECRET` di Vercel
3. Extensions → Apps Script → pilih fungsi `installAutoSyncTrigger` → **Run**.
   Trigger `checkAutoSync` lalu berjalan tiap menit.
4. Tombol "Sync sekarang" tersedia untuk semua pengguna yang login; tombol
   "Rebuild Sheet" tetap hanya untuk admin. Endpoint inkremental menerima user
   mana pun yang terautentikasi, sedangkan `mode=rebuild` tetap admin-only.
   Vercel cron harian tetap dipertahankan sebagai fallback.

Endpoint `/api/cron/sync-laporan-teknik` mengembalikan `deferred: true` saat masih
dalam masa tunggu, sehingga aman dipanggil tiap menit.

## 5. Firmware OTA (gratis)
- Upload web dan unduhan firmware memakai Supabase Storage bucket `firmware` (public).
- Firmware mengunduh lewat HTTPS dari `FIRMWARE_OTA_BASE_URL` di
  `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Config.h`.
- Metadata rilis tetap di RTDB (`projects/power-monitoring/firmware`). Key
  history memakai versi dengan titik diganti garis bawah, misalnya `1_2_3`.
- Kredensial pilot Firebase diisi saat build lewat `UPA_PM_PILOT_EMAIL` dan
  `UPA_PM_PILOT_PASSWORD`; jangan simpan kredensial nyata di repo.
- Tanpa perangkat fisik, alur web dan metadata bisa diuji, tetapi flashing nyata
  tetap perlu verifikasi di hardware.

## 6. Google Sign-In
- Firebase Console → Authentication → Sign-in method → enable Google.
- Tambahkan Authorized domains (`localhost`, domain produksi).
