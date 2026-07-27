# Gmail Tools

CLI Python untuk mencari, membaca, melihat label, dan mengunduh lampiran Gmail. Semua operasi memakai scope `https://www.googleapis.com/auth/gmail.readonly`; alat ini tidak dapat mengirim, menghapus, menandai, atau mengubah email.

Jalankan semua perintah dari root repository dengan Python virtual environment yang sudah ada: `scripts/python/venv/bin/python`.

## Siapkan Google Cloud

1. Buka [Google Cloud Console](https://console.cloud.google.com/), lalu buat project baru atau pilih project yang ada.
2. Buka **APIs & Services > Library**, cari **Gmail API**, lalu klik **Enable**.
3. Buka **APIs & Services > OAuth consent screen** dan konfigurasi consent screen. Isi informasi aplikasi; untuk aplikasi `External` dalam mode pengujian, tambahkan akun Gmail yang akan dipakai ke **Test users**.
4. Buka **APIs & Services > Credentials > Create Credentials > OAuth client ID**. Pilih **Desktop app**, beri nama bila diperlukan, lalu buat client.
5. Unduh JSON client OAuth, namai file tersebut `credentials.json`, lalu letakkan tepat di samping `gmail_tool.py`:

   ```text
   scripts/python/gmail-tools/credentials.json
   ```

## Instalasi dan Autentikasi

Pasang dependensi ke virtual environment repository:

```bash
scripts/python/venv/bin/python -m pip install -r requirements.txt
```

Mulai OAuth di browser. Setelah izin disetujui, token tersimpan sebagai `scripts/python/gmail-tools/token.json`.

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py auth
```

Periksa tanpa membuka browser:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py status
```

Nilai status: `authenticated`, `token-expired`, atau `credentials-required`. Token kedaluwarsa yang memiliki refresh token akan diperbarui saat menjalankan perintah yang memerlukan API.

## Perintah

Lihat semua label Gmail:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py labels
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py labels --json
```

Cari maksimal lima email dan tampilkan metadata:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "from:admin@otgroup.co.id has:attachment" --max-results 5
```

`search` menerima `-q`/`--query`, `--max-results` (default `10`), `-d`/`--download` untuk mengunduh lampiran hasil, dan `-o`/`--outdir` (default `output`) untuk tujuan unduhan.

Baca satu email atau beberapa ID yang dipisahkan koma:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m MESSAGE_ID --json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m ID_PERTAMA,ID_KEDUA
```

Unduh semua lampiran dari satu email atau beberapa ID ke folder tujuan:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py download -m MESSAGE_ID -o ./downloads
```

## JSON dan Penyimpanan

`labels`, `search`, dan `read` mendukung `-j`/`--json`. `search` dan `read` juga mendukung `-s`/`--save [PATH]`:

```bash
# JSON ke terminal
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "is:unread" --json

# Simpan ke path tertentu; hasil tetap ditampilkan di terminal
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m MESSAGE_ID --save ./hasil/email.json

# Tanpa PATH, simpan otomatis ke output/search-YYYYMMDD-HHMMSS.json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "label:inbox" --save
```

## Operator Pencarian Gmail

Gunakan sintaks pencarian Gmail pada nilai `-q`/`--query`:

| Operator | Contoh |
| --- | --- |
| Pengirim | `from:admin@otgroup.co.id` |
| Subjek | `subject:"laporan produksi"` |
| Sesudah tanggal | `after:2026/07/01` |
| Sebelum tanggal | `before:2026/08/01` |
| Memiliki lampiran | `has:attachment` |
| Nama lampiran | `filename:laporan.xlsx` |
| Belum dibaca | `is:unread` |
| Label | `label:inbox` |

Operator dapat digabungkan, misalnya `from:admin@otgroup.co.id has:attachment filename:xlsx`. Pencarian tanggal `after:` dan `before:` menggunakan batas tengah malam PST kecuali memakai epoch timestamp; pertimbangkan zona waktu ini saat membatasi tanggal laporan.

## Keamanan

- Scope OAuth hanya `gmail.readonly`. Jangan mengubah scope tanpa kebutuhan yang disetujui.
- `credentials.json` berisi identitas client OAuth dan `token.json` berisi token akses akun. Jangan kirim, unggah, bagikan, atau commit keduanya. Keduanya sudah dicantumkan dalam `scripts/python/gmail-tools/.gitignore`.
- Simpan hasil JSON dan lampiran di lokasi aman. Folder `output/` juga diabaikan Git.
- Unduhan menyimpan lampiran sebagai file lokal; nama file disanitasi dan nama bentrok diberi nomor, tetapi tetap periksa file sebelum membuka atau mengeksekusinya.

## Troubleshooting

| Gejala | Penyebab umum dan tindakan |
| --- | --- |
| `credentials-required` atau file tidak ditemukan | Pastikan file OAuth bernama `credentials.json` dan berada di `scripts/python/gmail-tools/`. Jalankan `auth` kembali. |
| Browser OAuth menolak akses atau `access_denied` | Pastikan Gmail API aktif, consent screen dikonfigurasi, dan akun ditambahkan sebagai test user bila aplikasi External masih Testing. |
| Token tidak valid atau scope berubah | Hapus hanya `scripts/python/gmail-tools/token.json`, lalu jalankan `auth` agar izin baru dibuat. Jangan hapus `credentials.json`. |
| Error API `403`, `429`, atau rate limit | Periksa apakah Gmail API diaktifkan untuk project benar. Alat mencoba ulang rate-limit `429` serta `403` tertentu sampai tiga kali; tunggu lalu ulangi bila tetap gagal. |
| Error jaringan, timeout, atau DNS | Periksa koneksi internet, proxy/VPN/firewall, lalu ulangi perintah. API Gmail dan endpoint OAuth harus dapat diakses. |
| `ModuleNotFoundError` | Jalankan perintah instalasi di atas dengan `scripts/python/venv/bin/python`, bukan Python sistem. |
