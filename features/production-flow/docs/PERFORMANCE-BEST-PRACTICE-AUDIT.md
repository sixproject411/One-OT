# Production Flow Table/Tab Performance Audit

Catatan ini dipakai sebagai bekal audit dan peningkatan performa untuk tab/table lain di `features/production-flow`, berdasarkan pelajaran dari optimasi `Plan vs Actual`.

Tujuan utamanya:

- meningkatkan performa tanpa mengubah logic bisnis inti
- membedakan mana masalah logic, mana masalah render, mana masalah Firebase
- memberi urutan kerja yang aman dan general

## Prinsip utama

### 1) Logic bisnis tidak boleh berubah

Saat melakukan optimasi, yang harus tetap identik:

- hasil merge / transform data
- hasil subtotal / total / grand total
- cutoff behavior
- filter business rules
- chart / pareto / summary output yang bergantung pada data yang sama

Kalau ada perubahan UX kecil untuk performa, pastikan itu sadar dan terisolasi, misalnya:

- tab inactive di-unmount
- auto-fit tidak lagi otomatis
- jump input diberi debounce

### 2) Optimasi harus dibagi per layer

Jangan langsung lompat ke "React lambat" atau "Firebase boros". Audit harus dibagi ke layer berikut:

1. data source / Firebase
2. transform / builder / selector
3. render path layar
4. analytics tambahan (chart, pareto, summary)
5. UX helpers (auto-fit, jump, copy menu, style editor, export)

## Checklist audit umum

### A. Audit source data dan Firebase

Periksa hal-hal ini:

- berapa listener aktif saat tab dibuka
- apakah tab inactive masih mounted dan tetap subscribe
- apakah snapshot mem-parse payload besar berulang-ulang
- apakah ada write ganda ke doc bulanan + `latest`
- apakah autosave config terlalu sering menembak Firestore

Pertanyaan audit:

- apakah semua listener benar-benar diperlukan saat tab aktif?
- apakah listener bisa hidup hanya saat tab itu sedang dibuka?
- apakah payload besar disimpan sebagai JSON string besar dan selalu di-parse ulang?
- apakah save config perlu debounce atau batching?

Tindakan umum:

- unmount tab berat yang tidak aktif
- kurangi listener background
- debounce autosave config
- hindari listener churn yang tidak perlu

### B. Audit builder / transform / selector

Cari gejala berikut:

- satu perubahan kecil memicu banyak `useMemo` besar berantai
- agregat dihitung ulang berulang kali dari data harian yang sama
- subtotal dan grand total dihitung lewat pass tambahan setelah merge utama
- chart/pareto melakukan scan ulang data yang sebenarnya sudah pernah dihitung

Pertanyaan audit:

- apakah ada chain seperti `raw -> merged -> filtered -> display -> preview -> analytics` yang terlalu panjang?
- apakah period / ytd / grand dihitung ulang berkali-kali?
- apakah selector untuk chart dan pareto duplikatif?

Tindakan umum:

- buat shared preprocessing / analytics index
- cache pembacaan nilai row dan hasil sum per row
- satukan selector yang dipakai banyak consumer
- kurangi full-array pass yang tidak perlu

### C. Audit render path layar

Cari hal-hal ini:

- render layar masih membuat object berat yang sebenarnya cocok untuk export saja
- parent component terlalu gemuk dan memegang terlalu banyak state
- virtualized grid tetap berat karena tiap cell punya wrapper mahal
- helper seperti auto-fit melakukan scan seluruh tabel saat mount

Pertanyaan audit:

- apakah render layar membuat worksheet / workbook / blob padahal belum export?
- apakah komponen parent merender grid, toolbar, style editor, chart, dan pareto sekaligus?
- apakah setiap cell dibungkus menu/dropdown yang sebenarnya jarang dipakai?
- apakah auto-fit jalan otomatis untuk tabel besar?

Tindakan umum:

- keep export-only work di jalur export, bukan render layar
- pecah komponen besar jadi panel kecil yang sempit props-nya
- buat cell renderer semurah mungkin
- ubah auto-fit jadi manual, lazy, atau sampling

### D. Audit analytics tambahan

Yang sering luput:

- chart dan pareto scan ulang tabel besar sendiri-sendiri
- opsi line / periode / produk dihitung ulang dari data mentah setiap render
- summary rows dipilih ulang berkali-kali di beberapa komponen

Tindakan umum:

- bangun satu analytics model dari output tabel
- reuse daftar line, group kolom, row by line, summary row, product options
- kirim hasil preprocessing ke chart/pareto, bukan raw table besar terus-menerus

### E. Audit state dan rerender

Cari hal-hal ini:

- state transient bercampur dengan derived data besar
- popover/style draft/export flags memicu rerender subtree berat
- callback tidak stabil membuat child ikut rerender

Tindakan umum:

- pisahkan state transient dari subtree berat
- memoize callback hanya jika prop stability memang dijaga
- pecah panel `Toolbar`, `Grid`, `Analytics`, `StyleEditor` bila perlu

## Urutan perbaikan yang disarankan

Urutan ini biasanya paling aman dan paling tinggi ROI-nya.

### Tahap 1: High ROI, low risk

- unmount tab inactive
- debounce jump input / autosave
- hapus auto-fit otomatis untuk tabel besar
- hapus render wrapper mahal yang tidak selalu dibutuhkan

### Tahap 2: Medium risk, high impact

- pindahkan kerja berat dari render path ke preprocessing memoized
- buat shared analytics index
- cache sum/agregasi per row di builder
- hentikan pembuatan object export-only saat render layar

### Tahap 3: Architectural cleanup

- pecah parent component besar
- satukan selector besar ke layer khusus
- rapikan boundary antara data transform, view model, dan UI

### Tahap 4: Data-shape review

Lakukan ini hanya jika setelah optimasi UI/selector masih berat.

- audit ukuran doc Firestore
- audit parse cost JSON besar
- pertimbangkan chunking / reshaping data bila volume memang sudah besar

## Anti-pattern yang harus diwaspadai

- hidden tab tetap mounted dan tetap subscribe
- `aoa_to_sheet` atau kerja `XLSX` lain dipakai untuk render layar
- auto-fit full scan jalan otomatis saat mount
- chart dan pareto masing-masing scan tabel besar dari nol
- subtotal/grand total dihitung dengan terlalu banyak pass terpisah
- autosave tiap klik tanpa debounce
- parent component memegang semua state dan semua derived data besar
- optimasi dilakukan sambil mengubah logic bisnis tanpa baseline verifikasi

## Guardrail saat implementasi

Sebelum bilang optimasi aman, cek ini:

- angka tabel sebelum vs sesudah sama
- subtotal / total / grand total sama
- cutoff output sama
- chart dan pareto untuk pilihan yang sama tetap sama
- tidak ada listener baru yang hidup tanpa alasan
- state yang reset karena unmount memang state lokal non-persisted

## Checklist verifikasi setelah perubahan

### Verifikasi logic

- bandingkan beberapa line/item penting sebelum vs sesudah
- bandingkan row `TOTAL LINE`
- bandingkan row `TOTAL`
- bandingkan hasil chart untuk line yang sama
- bandingkan hasil pareto untuk periode dan baseline yang sama

### Verifikasi UX

- buka tab pertama kali: tidak freeze
- scroll grid tetap lancar
- pindah line/chart terasa responsif
- export tetap berhasil
- auto-fit tetap bisa dipakai bila memang ada tombolnya

### Verifikasi teknis

- `pnpm exec tsc --noEmit`
- `pnpm exec eslint <file-file yang diubah>`
- review `git diff` untuk memastikan tidak ada logic drift yang tidak sengaja

## Template audit singkat untuk tab lain

Pakai format ini saat mulai audit tab/table lain.

```md
## Audit <Nama Tab>

### Logic inti yang harus tetap sama
- ...

### Sumber data / listener
- ...

### Derived pipeline
- raw -> ... -> ... -> render

### Hotspot utama
- ...

### Quick wins
- ...

### Refactor lanjutan
- ...

### Risiko behavior non-bisnis
- ...

### Verifikasi wajib
- ...
```

## Ringkasan praktis

Kalau mau versi paling singkat:

1. audit listener dan hidden mounted tab
2. audit chain transform besar
3. audit render path yang masih melakukan kerja export-only
4. audit chart/pareto/summary yang scan ulang data
5. audit state transient yang membuat subtree berat ikut rerender
6. optimasi tanpa mengubah output logic
7. verifikasi angka sebelum vs sesudah

Itu pola general yang sebaiknya dipakai untuk semua tab / table besar berikutnya.
