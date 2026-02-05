# Mixer Automation

## ID Proyek
- projectId: mixer-automation

## Ringkasan
Mixer Automation adalah sistem smart water dosing untuk proses pencampuran. Dashboard menampilkan level air realtime, status valve, dan panel kontrol untuk start/stop pengisian berdasarkan target volume.

## Alias/Penyebutan Umum
- mixer automation
- mixer-automation
- mixer
- mixing
- pengaduk
- pencampur
- dosing
- water dosing

## Fitur Utama
- Live monitor volume air (current/target) dengan gauge visual.
- Status proses (FILLING, FAULT, COMPLETED, OFFLINE).
- Flow rate realtime (L/m) dan status valve (OPEN/CLOSED).
- Control panel: input volume manual dan recipe presets.
- Emergency stop untuk menghentikan aliran dengan cepat.
- Reset system saat fault atau selesai.

## Data & Sensor
- `currentVolume` (liter) dan `targetVolume` (liter).
- `flowRate` (L/m).
- `valveOpen` (boolean).
- `state` (FILLING | FAULT | COMPLETED | OFFLINE).

## Field Data (Dashboard)
- **status**: `state`, `currentVolume`, `targetVolume`, `flowRate`, `valveOpen`
- **info**: `name` (opsional, untuk label unit)

## Alur Penggunaan di Dashboard
1. Buka panel Mixer dan pastikan status system online.
2. Pilih target volume (manual atau preset).
3. Klik START untuk memulai pengisian.
4. Pantau gauge dan flow rate selama proses.
5. Gunakan EMERGENCY STOP jika perlu menghentikan aliran.
6. Jika state FAULT/COMPLETED, gunakan RESET.

## Preset Resep (UI)
- Wafer Coklat: 120 L
- Wafer Vanilla: 100 L
- Wafer Berry: 80 L
- Standard Batch: 50 L

## Alert & Tindakan
- **FAULT**: lakukan RESET, cek kondisi valve dan controller.
- **OFFLINE**: cek koneksi network dan power controller.
- **Emergency Stop**: segera hentikan aliran jika terjadi kondisi tidak aman.

## Troubleshooting
- **Tidak bisa START** -> pastikan volume valid dan device online.
- **Flow rate 0** -> cek valve dan supply air.
- **Status OFFLINE** -> cek koneksi jaringan controller dosing.

## Catatan Keselamatan
- Pastikan tank kosong dan drain valve tertutup sebelum start.
- Emergency Stop akan memutus daya ke solenoid valve.

## Referensi UI
- components/dashboard/mixer/dashboard.tsx

## Referensi Firmware
- Belum tersedia (firmware belum selesai).

## Catatan Pemeliharaan
- Terakhir diperbarui: 2026-02-05
- Pemilik konten: Engineering R&D
