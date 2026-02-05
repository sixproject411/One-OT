# Energy Monitoring

## ID Proyek
- projectId: energy-monitoring

## Ringkasan
Energy Monitoring memantau konsumsi listrik per device secara realtime (RTDB) dan historis (Firestore). Dashboard menampilkan KPI agregat, detail device, tren realtime, serta chart history dengan filter device dan tanggal.

## Alias/Penyebutan Umum
- energy monitoring
- energy-monitoring
- energi
- listrik
- daya
- power
- konsumsi energi
- kWh

## Fitur Utama
- Realtime device list + status online/offline.
- KPI agregat: total power, total energy, total cost, average voltage.
- Detail device di panel samping (Sheet) dengan metric tiles.
- Realtime trend chart (buffer terbatas) dengan pilihan series.
- History chart + tabel dengan filter device, rentang tanggal, dan pencarian.
- Export history (current view / all history).
- Dev tools (admin): buat device, kirim data RTDB, tambah history entry.

## Data & Sensor
- Parameter utama: `voltage`, `current`, `power`, `energy`, `frequency`, `powerFactor`, `cost`.
- Status realtime menyertakan `timestamp` untuk menentukan online/offline.
- Device dianggap **offline** jika `timestamp` terakhir > 120 detik.

## Field Data (Backend)
**Realtime (RTDB)**
- `info`: `name`, `location`, `firmware`, `model` (opsional)
- `status`: `timestamp`, `voltage`, `current`, `power`, `energy`, `frequency`, `powerFactor`, `cost`

**History (Firestore)**
- `deviceId`, `eventAt`
- `voltage`, `current`, `power`, `energy`, `frequency`, `powerFactor`, `cost`
- `location`, `firmware` (opsional)

## Alur Penggunaan di Dashboard
1. Buka tab **Devices** untuk melihat KPI dan daftar device.
2. Pilih device untuk melihat detail (metric tiles + chart realtime).
3. Buka tab **History** untuk filter data per device dan rentang tanggal.
4. Export data sesuai kebutuhan (current view / all history).
5. (Admin) gunakan tab **Settings** untuk dev tools.

## Chart & Series
- Series tersedia: Voltage, Current, Power, Energy, Frequency, Power Factor, Cost.
- Realtime chart menggunakan buffer terbatas dari RTDB.

## Alert & Tindakan
- **Offline**: periksa koneksi listrik dan jaringan device.
- **Data anomali** (nilai 0 atau NaN): cek sensor/metering dan wiring.
- **Cost tinggi**: evaluasi beban dan jadwal operasi.

## Troubleshooting
- **Tidak ada device** -> pastikan RTDB memiliki entry device.
- **Realtime tidak bergerak** -> cek timestamp status dan koneksi RTDB.
- **History kosong** -> pastikan event history dibuat di Firestore.

## Dev Tools (Admin)
- Create Device (RTDB) dengan info default.
- Send RTDB Reading (manual/random).
- Add History Entry (manual/random).
- Model device bisa diisi (contoh placeholder di UI: `PZEM-004T`).

## Referensi UI
- components/dashboard/energy-monitoring/dashboard.tsx

## Referensi Firmware
- Belum tersedia (firmware belum selesai).

## Catatan Pemeliharaan
- Terakhir diperbarui: 2026-02-05
- Pemilik konten: Engineering R&D
