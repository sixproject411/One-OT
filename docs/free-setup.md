# Setup Gratis (Tanpa Blaze)

Panduan ini untuk menjalankan OT-UPA-Insight dengan kuota gratis (Spark + layanan gratis eksternal).

## 1. Firebase (Spark)
- Buat/ gunakan project Firebase Anda.
- Deploy rules:
  ```bash
  firebase deploy --only firestore,database --project <project-id>
  ```
- Isi `.env.local` dari `firebase apps:sdkconfig web ...`.

## 2. Supabase Storage (gratis) untuk lampiran daily report
1. Buat project gratis di https://supabase.com.
2. Storage → New bucket → `daily-reports` (public).
3. SQL Editor → jalankan:
   ```sql
   create policy "anon upload" on storage.objects for insert to anon with check (bucket_id = 'daily-reports');
   create policy "anon read" on storage.objects for select to anon using (bucket_id = 'daily-reports');
   create policy "anon delete" on storage.objects for delete to anon using (bucket_id = 'daily-reports');
   ```
4. Isi env:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=daily-reports
   ```

## 3. Cron cleanup (gratis)
Endpoint: `/api/cron/cleanup-power-history`

1. Firebase Console → Project Settings → Service Accounts → Generate new private key.
2. Set env:
   ```env
   FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account",...}
   CRON_SECRET=isi-secret-acak
   ```
3. Jadwalkan cron-job.org memanggil:
   ```
   https://domain-anda/api/cron/cleanup-power-history?secret=isi-secret-acak
   ```
   setiap hari.

## 4. Firmware OTA (opsional, butuh Blaze)
- Fitur upload firmware OTA masih memakai Firebase Storage (butuh Blaze).
- Jika tidak memakai OTA, abaikan; core monitoring tetap jalan.

## 5. Google Sign-In
- Firebase Console → Authentication → Sign-in method → enable Google.
- Tambahkan Authorized domains (`localhost`, domain produksi).
