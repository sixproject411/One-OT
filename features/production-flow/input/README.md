# Production Flow Input Config

Konfigurasi untuk Tab Input Production Flow dipusatkan di:

- `features/production-flow/input/config.ts`

Tujuan konfigurasi ini:

- Menghindari magic value tersebar di banyak file.
- Menjaga behavior bulanan tetap konsisten antar preset.
- Memudahkan override default melalui kode (tanpa ubah UI logic utama).

## Apa yang bisa diatur

Semua default ada di `DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG`.

### 1) Custom End Days default

- `customEndDaysInputDefault`
- `customEndDaysInputPlaceholder`
- `customEndDaysInputHelpText`

Contoh: ubah default dari `8,15,22` ke `7,14,21`.

### 2) Marker workbook (dengan alias)

- `markers.tgl`
- `markers.hari`
- `markers.item`
- `markers.grand`
- `markers.total`

Setiap marker punya:

- `primary`: label utama untuk output/header.
- `aliases`: daftar label yang dianggap setara saat parsing.

Contoh:

```ts
markers: {
  tgl: { primary: "TGL", aliases: ["TGL", "TANGGAL"] }
}
```

### 3) Upload policy per preset/mode

`DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.uploadPolicies` defines 18 policies:

- `auto`, `none`
- `attendance`, `attendance-manual`, `employee-database`
- `rp-wafer`, `lhp-input-fg`
- `eepe`, `eepe-per-gramasi`, `eepe-manual`
- `bp-rekap-bs`, `estimasi-bs`
- `oee-entry`, `oee-report`, `oee-master-capacity`, `downtime`
- `mpp`, `mpp-tk`

Field:

- `accept`: ekstensi file yang diizinkan.
- `multiple`: boleh upload multi file atau tidak.
- `browseLabel`: teks tombol browse.

### 4) Pivot schema per preset

- `pivotSchemas.<preset>.headerRowCount`
- `pivotSchemas.<preset>.metaColCount`

Dipakai untuk validasi apakah preview punya data bulanan yang valid (`hasMonthlyDataRows`).

## Helper yang tersedia

- `markerMatches(value, marker)`
- `normalizeMarkerValue(value)`
- `resolveUploadPolicy(modeOrPreset)`
- `hasMonthlyDataRows(preset, aoa)`

## Cara override (code-level)

Untuk saat ini, override dilakukan dengan mengubah nilai di `DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG`.

Jika nanti butuh per-project override, bisa ditambah layer terpisah (mis. merge config dari Firestore/env), sementara default ini tetap jadi fallback.

## Catatan penting

- Setelah mengubah config, jalankan:
  - `pnpm lint`
  - `pnpm build`
- Jika mengganti marker, pastikan workbook sumber memang memakai label sesuai alias yang kamu set.
