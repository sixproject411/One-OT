# Audit Paritas — OT-UPA Insight

- Tanggal audit: 18 November 2026
- Baseline upstream: `otgroup-dev/OT-UPA-Insight@9b176e31`
- Repo hasil: `sixproject411/OT-UPA-Insight@036fc30e`
- Production: <https://ot-upa-insight.vercel.app>
- Prinsip: fungsional identik dengan upstream, memakai akun sendiri, tetap gratis (Firebase Spark, tanpa Blaze).

## Ringkasan

- Ada 37 file berbeda dari upstream. Semuanya adaptasi akun/gratis: rebrand Firebase, Supabase Storage untuk lampiran daily report dan firmware OTA, Vercel Cron untuk cleanup, dokumentasi, konfigurasi firmware, dan kontak support.
- Tidak ada fitur web yang dihapus atau diubah alurnya.
- 13 modul proyek tampil dan dapat dibuka.
- `sixproject411@gmail.com` adalah admin aplikasi. `admin@gmail.com` sudah dinonaktifkan dan role Firestore-nya diturunkan menjadi `user`.
- Google Sign-In sudah aktif: provider `google.com` enabled, OAuth client web dibuat otomatis, consent screen berstatus **In production**.
- Cron cleanup terbukti menghapus history kedaluwarsa dan mempertahankan history hari berjalan.
- AI Chat aktif memakai Google AI Studio; 50 model Google tersedia dan prompt uji berhasil dijawab.
- OTA firmware sudah memakai Supabase Storage + HTTP OTA, dan firmware berhasil dikompilasi. Flashing ke perangkat fisik belum diuji karena tidak ada hardware.
- Sisa risiko utama: RTDB dan Firestore catch-all masih terbuka seperti upstream.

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
| Profil user | `users/{uid}` | 2 profil; `sixproject411@gmail.com` admin, `admin@gmail.com` user nonaktif | Lulus |
| RTDB | Realtime database | Terhubung; telemetry perangkat nyata menunggu hardware | Lulus |
| Lampiran daily report | Firebase Storage | Supabase Storage; upload/read/delete teruji | Lulus |
| Cleanup power history | Cloud Functions | Vercel Cron + route API | Lulus |
| Deployment | Vercel | Production aktif, auto-deploy GitHub | Lulus |
| OTA firmware | Firebase Storage | Supabase Storage + HTTP OTA; web upload, RTDB publish, dan compile firmware teruji | Lulus |
| AI Chat | Butuh API key provider | Google AI Studio aktif; 50 model, prompt uji berhasil | Lulus |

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
- Bucket `firmware` (public) dibuat dengan policy anon `insert`, `select`, `update`, `delete`; upload/baca/hapus objek dummy `9.9.9.bin` → `200`

### AI Chat (Google AI Studio)

- `GOOGLE_GENERATIVE_AI_API_KEY` tersimpan di Vercel production/preview/development.
- `/admin/ai-settings` menampilkan Google `50/50` model enabled.
- Preferensi user diset ke `google/gemini-3.5-flash-lite`.
- Prompt UI “Balas satu kata: SIAP” dijawab “SIAP! 🧇”.
- Catatan: `gemini-2.5-flash` mengembalikan `404` untuk pengguna baru; Google mengarahkan ke model 3.x. `gemini-3.8-flash` sempat `503` karena permintaan tinggi, sehingga fallback yang dipakai adalah `gemini-3.5-flash-lite`.

### OTA Firmware (Supabase + HTTP)

- Web upload device uji `UPA-PWR-TEST` mengirim `POST` ke Supabase Storage → `200`.
- RTDB `projects/power-monitoring/firmware/latest` dan `history/1_0_1` terisi setelah perbaikan encoding key (RTDB menolak `.` pada key).
- Firmware dikompilasi dengan `arduino-cli 1.6.0`, core ESP32 `3.3.12`, `EXITCODE:0`; flash `1.261.144` byte (96%), RAM statis `53.576` byte (16%).
- Flashing ke perangkat fisik dan reboot pasca-OTA belum diuji karena tidak ada hardware.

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
| `/projects/power-monitoring/device/UPA-PWR-TEST` | Halaman device + panel Cloud OTA terbuka |
| `/chat` | Model Google tampil; prompt uji dijawab |
| `/settings` | Terbuka; preferensi AI Google |
| `/profile` | Terbuka, data admin benar |
| `/activity` | Terbuka, kosong (belum ada log) |
| `/about` | Terbuka |
| `/help` | Terbuka |
| `/admin/users` | 2 user; 1 admin aktif, 1 nonaktif |
| `/admin/projects` | 13 proyek |
| `/admin/ai-settings` | 5 provider, Google 50 model |

Tidak ada error console pada halaman yang diuji.

## Gap yang Sudah Ditutup

### 1. AI Chat

- Dipakai Google AI Studio (`GOOGLE_GENERATIVE_AI_API_KEY`).
- 50 model Google enabled; preferensi user `gemini-3.5-flash-lite`; prompt UI teruji.
- Tidak memakai Blaze; kuota gratis Google AI Studio berlaku.

### 2. OTA Firmware

- Upload web dan unduhan firmware memakai Supabase Storage bucket `firmware` (public).
- Firmware memakai `HTTPClient` + `WiFiClientSecure` + `Update`; metadata rilis tetap di RTDB.
- Kredensial pilot menjadi macro build-time; tidak ada kredensial nyata di source.
- Firmware berhasil dikompilasi; flashing ke hardware masih menjadi pekerjaan lapangan.

### 3. Sentry (opsional)

`NEXT_PUBLIC_SENTRY_DSN` dan `SENTRY_DSN` belum diisi. Tidak memengaruhi fitur pengguna; hanya monitoring error.

## Catatan Keamanan

- `sixproject411@gmail.com` memakai password kuat hasil rotasi; password lama tidak berlaku.
- `admin@gmail.com` sudah dinonaktifkan (`USER_DISABLED`), refresh token dicabut, dan role Firestore diturunkan menjadi `user`.
- Kredensial pilot firmware tidak lagi ditulis di source. Nilai nyata diisi saat build lewat `UPA_PM_PILOT_EMAIL` dan `UPA_PM_PILOT_PASSWORD`.
- RTDB memakai `".read": true, ".write": true`, dan Firestore memiliki catch-all terbuka. Ini sama dengan upstream, tetapi sebaiknya dikunci bertahap setelah semua alur perangkat dipastikan memakai auth.
- Bucket Supabase `daily-reports` dan `firmware` bersifat public; policy anon mengizinkan upload/update/delete. Risiko penyalahgunaan ada, meskipun URL aplikasi tidak dipublikasikan.
- `.env.local`, service account key, dan cron secret tidak boleh di-commit. Saat ini sudah di-ignore.
- Firmware masih memakai `setInsecure()` untuk TLS pilot; validasi CA perlu ditambahkan sebelum produksi massal.

## Rekomendasi Urutan Tindak Lanjut

1. Flash firmware hasil compile ke perangkat nyata dan uji OTA end-to-end (upload → unduh → reboot → versi baru terlapor).
2. Kunci RTDB/Firestore bertahap dan perketat policy Supabase, terutama bucket `firmware`.
3. Tambahkan validasi CA/TLS di firmware dan web jika perangkat dipakai di jaringan produksi.
4. Isi Sentry DSN bila monitoring error dibutuhkan.
5. Hapus bucket Supabase duplikat `daily-report` jika sudah dipastikan kosong.
