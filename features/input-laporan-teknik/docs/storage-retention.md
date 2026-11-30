# Retensi foto Input Laporan Teknik

Foto laporan teknik memakai strategi dua lapis: Supabase sebagai penyimpanan
`hot` dan Google Drive sebagai arsip permanen. Tidak ada aturan umur tetap —
penghapusan terjadi hanya saat kapasitas `hot` mendekati batas (mekanisme CCTV).

## Alur

```
upload → Supabase (asli + thumbnail 128 px) → Firestore storageState="hot"
       → sync Drive + Sheet → driveFileId tersimpan
       → cron: total hot > 85% budget → hapus foto tertua yang sudah punya Drive
       → Firestore storageState="archived", path tetap disimpan sebagai kunci
```

Tampilan: `hot` memakai thumbnail/file Supabase, `archived` memakai
`drive.google.com/thumbnail?id=...&sz=w200|w1600` dengan fallback
`lh3.googleusercontent.com/d/{id}` lalu tombol "Buka di Drive".

Dokumen laporan di Firestore **tidak pernah dihapus** oleh retensi. Saat user
menghapus laporan/foto, file Supabase dihapus tetapi file Drive tetap menjadi
arsip.

## Konfigurasi

| Env | Default | Fungsi |
|---|---|---|
| `LAPORAN_STORAGE_BUDGET_BYTES` | `800000000` | Budget hot laporan teknik |
| `LAPORAN_RETENTION_MAX_DELETES` | `250` | Maksimum foto per run |
| `LAPORAN_RETENTION_MIN_INTERVAL_MS` | `43200000` (12 jam) | Interval minimum scan retensi |
| `SUPABASE_SERVICE_ROLE_KEY` | disarankan (fallback ke `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | Hapus file Supabase dari server |
| `GOOGLE_DRIVE_FOLDER_ID` | wajib | Folder Shared Drive |
| `GOOGLE_DRIVE_SHARED_DRIVE_ID` | opsional | ID Shared Drive |
| `GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL` / `SECRET` | opsional | Upload via Apps Script |

Ambang: high water 85% (680 MB), low water 70% (560 MB). Scan memakai cursor
`hotFloorCreatedAtMs` di `meta/storage-usage` agar laporan lama yang sudah
`archived` tidak dipindai ulang.

## Operasional

1. Siapkan folder di Workspace Shared Drive, bagikan "Anyone with the link",
   dan tambahkan service account sebagai member. Uji di incognito:
   `https://drive.google.com/thumbnail?id=<FILE_ID>&sz=w400`.
2. Isi env di atas di `.env.local` dan Vercel.
3. Jalankan backfill dulu:

   ```bash
   pnpm tsx scripts/backfill-laporan-teknik-storage.ts        # dry-run
   pnpm tsx scripts/backfill-laporan-teknik-storage.ts --apply
   ```

4. Cron `/api/cron/sync-laporan-teknik` (01:30 WIB) menjalankan sync Drive dulu,
   lalu retensi. Tidak perlu cron baru.
5. Pantau `projects/input-laporan-teknik/meta/storage-usage` (`totalBytes`,
   `archivedCount`, `skippedCount`, `ok`). `skippedCount > 0` berarti ada foto
   tanpa salinan Drive dan tidak dihapus — perlu cek sinkronisasi.
6. Trigger Apps Script `checkAutoSync` sudah 10 menit untuk menjaga kuota runtime.

## Batasan yang diketahui

- File hasil unggah yang gagal membuat laporan (orphan) tidak terhitung dalam
  `totalBytes`. Jalankan `pnpm cleanup:laporan-teknik-orphans` (dry-run) atau
  `pnpm cleanup:laporan-teknik-orphans -- --apply` untuk membersihkannya.
- Bucket `daily-reports` dipakai bersama daily report. Budget 800 MB sengaja
  menyisakan ±200 MB headroom; upload ditolak bila pemakaian laporan teknik
  sudah melewati 95% budget.
- Jika admin Workspace melarang sharing publik, thumbnail Drive gagal dimuat
  dan perlu proxy server dengan service account.
