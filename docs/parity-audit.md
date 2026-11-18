# Audit Paritas — OT-UPA Insight

- Tanggal audit: 18 November 2026
- Baseline upstream: `otgroup-dev/OT-UPA-Insight@9b176e31`
- Repo hasil: `sixproject411/OT-UPA-Insight@695123b6`
- Production: <https://ot-upa-insight.vercel.app>
- Prinsip: fungsional identik dengan upstream, memakai akun sendiri, tetap gratis (Firebase Spark, tanpa Blaze).

## Ringkasan

- Ada 29 file berbeda dari upstream. Semuanya adaptasi akun/gratis: rebrand Firebase, Supabase Storage untuk lampiran daily report, Vercel Cron untuk cleanup, dokumentasi, konfigurasi firmware, dan kontak support.
- Tidak ada fitur web yang dihapus atau diubah alurnya.
- 13 modul proyek tampil dan dapat dibuka.
- Dua akun (`admin@gmail.com`, `sixproject411@gmail.com`) berperan `admin`.
- Google Sign-In sudah aktif: provider `google.com` enabled, OAuth client web dibuat otomatis, consent screen berstatus **In production**.
- Cron cleanup terbukti menghapus history kedaluwarsa dan mempertahankan history hari berjalan.
- Gap yang tersisa: AI Chat belum memiliki API key provider, dan OTA firmware membutuhkan Firebase Storage (Blaze) atau refactor ke Supabase.

## Matriks Paritas

| Komponen | Kondisi upstream | Kondisi hasil | Status |
|---|---|---|---|
| Kode fitur web | Next.js App Router, 13 modul | Sama; diff hanya adaptasi | Lulus |
| Firebase project | Milik otgroup | `six-project-ot-integrate-8b707` | Lulus |
| Auth email/password | Aktif | Aktif; 2 user | Lulus |
| Google Sign-In | Aktif | Aktif; OAuth client web otomatis | Lulus |
| Firestore rules | Deploy dari repo | Ter-deploy dan identik dengan file lokal | Lulus |
| Firestore indexes | 6 composite index | 6/6 `READY` | Lulus |
| Data proyek | Dokumen proyek | 13 dokumen aktif | Lulus |
| Profil user | `users/{uid}` | 2 profil, keduanya `admin` | Lulus |
| RTDB | Realtime database | Terhubung; saat ini kosong | Lulus |
| Lampiran daily report | Firebase Storage | Supabase Storage; upload/read/delete teruji | Lulus |
| Cleanup power history | Cloud Functions | Vercel Cron + route API | Lulus |
| Deployment | Vercel | Production aktif, auto-deploy GitHub | Lulus |
| OTA firmware | Firebase Storage | Belum tersedia tanpa Blaze | Gap |
| AI Chat | Butuh API key provider | UI aktif, model 0/0 | Gap |

## Verifikasi yang Dilakukan

### Endpoint

- `GET /api/health` → `200 {"ok":true}`
- `GET /api/cron/cleanup-power-history` tanpa secret → `401`
- Dengan `Authorization: Bearer <CRON_SECRET>` → `200`

### Cron cleanup (end-to-end)

- Dokumen history `factoryDate=2026-11-17` (kemarin) dibuat.
- Dokumen history `factoryDate=2026-11-18` (hari ini) dibuat.
- Cron production dipanggil.
- Hasil: `deletedCount=1`; dokumen kemarin terhapus, dokumen hari ini tetap ada.

### Supabase Storage

- Upload object uji ke bucket `daily-reports` → `200`
- Baca via public URL → `200`, isi sesuai
- Delete object uji → `200`

### Smoke test halaman

| Halaman | Hasil |
|---|---|
| `/auth/login` | Form email/password + tombol Google tampil |
| `/projects` | 13 proyek tampil |
| `/projects/energy-monitoring` | Terbuka |
| `/projects/mixer-automation` | Terbuka |
| `/projects/biscuit-counter` | Terbuka (placeholder upstream) |
| `/projects/tray-watcher` | Terbuka |
| `/projects/cooler-monitor` | Terbuka |
| `/projects/production-flow` | Terbuka |
| `/projects/production-daily-report-form` | Terbuka, 14 input |
| `/projects/shift-report-builder` | Terbuka |
| `/projects/yield-management-system` | Terbuka |
| `/projects/technical-warehouse` | Terbuka |
| `/projects/quick-attendance` | Terbuka |
| `/projects/apar-management` | Terbuka, empty state normal |
| `/projects/power-monitoring` | Terbuka, 0 perangkat |
| `/chat` | UI terbuka; model belum tersedia |
| `/settings` | Terbuka |
| `/profile` | Terbuka, data admin benar |
| `/activity` | Terbuka, kosong (belum ada log) |
| `/about` | Terbuka |
| `/help` | Terbuka |
| `/admin/users` | 2 user, 2 admin |
| `/admin/projects` | 13 proyek |
| `/admin/ai-settings` | 5 provider, 0 model |

Tidak ada error console pada halaman yang diuji.

## Gap dan Keputusan

### 1. AI Chat

UI dan penyimpanan preferensi sudah berjalan, tetapi belum ada API key provider sehingga daftar model kosong. Upstream juga memerlukan API key. Opsi gratis:

- Google AI Studio (`GOOGLE_GENERATIVE_AI_API_KEY`), disarankan karena memakai akun Google yang sama.
- Groq (`GROQ_API_KEY`).
- OpenRouter (`OPENROUTER_API_KEY`).

Setelah key dimasukkan ke environment Vercel, daftar model akan terisi dan chat dapat dipakai.

### 2. OTA Firmware

Web OTA dan firmware saat ini memakai Firebase Storage. Project Firebase berada di Spark dan belum punya bucket. Pilihan:

- **Tetap gratis:** refactor upload web ke Supabase Storage dan ubah firmware dari library Firebase Storage ke HTTP OTA. Perlu rebuild/flash firmware dan pengujian perangkat.
- **Blaze:** aktifkan Firebase Storage; perubahan kode minimal, tetapi memerlukan billing account.
- **Lewati:** biarkan OTA nonaktif sampai perangkat benar-benar dipakai.

### 3. Sentry (opsional)

`NEXT_PUBLIC_SENTRY_DSN` dan `SENTRY_DSN` belum diisi. Tidak memengaruhi fitur pengguna; hanya monitoring error.

## Catatan Keamanan

- Password `admin@gmail.com` masih lemah dan tertulis di `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Config.h`. Repo bersifat private, tetapi aplikasi dapat diakses publik. Rotasi password disarankan.
- RTDB memakai `".read": true, ".write": true`, dan Firestore memiliki catch-all terbuka. Ini sama dengan upstream, tetapi sebaiknya dikunci bertahap setelah semua alur perangkat dipastikan memakai auth.
- Bucket Supabase `daily-reports` bersifat public dan policy anon mengizinkan upload/delete. Risiko penyalahgunaan ada, meskipun URL aplikasi tidak dipublikasikan.
- `.env.local`, service account key, dan cron secret tidak boleh di-commit. Saat ini sudah di-ignore.

## Rekomendasi Urutan Tindak Lanjut

1. Rotasi password admin dan perbarui kredensial pilot firmware.
2. Masukkan API key provider AI (Google AI Studio/Groq/OpenRouter).
3. Putuskan jalur OTA: refactor Supabase, Blaze, atau lewati.
4. Kunci RTDB/Firestore bertahap dan perketat policy Supabase.
5. Hapus bucket Supabase duplikat `daily-report` jika sudah dipastikan kosong.
