# Tray Watcher

## ID Proyek
- projectId: tray-watcher

## Ringkasan
Tray Watcher memonitor durasi tray berada di area terbuka menggunakan sensor pressed/released. Alarm level meningkat setiap 3 detik, dan level 15 (45 detik) menandakan risiko kualitas (produk berpotensi kehilangan crispness). Dashboard menampilkan status realtime, histori loss events, serta ringkasan risiko per device.

## Alias/Penyebutan Umum
- tray watcher
- tray-watcher
- tray
- conveyor
- konveyor
- tray system

## Fitur Utama
- Realtime device list (online/offline, alarm level, firmware, lokasi).
- Device detail: alarm level, sensor status, uptime, WiFi RSSI.
- Milestone ladder (risk level naik tiap 3 detik).
- Notifikasi critical ketika alarm level >= 15.
- History & loss events per shift produksi.
- Export history ke Excel (current view / all history).
- Admin: edit/delete event history.

## Data & Sensor
- Sensor digital (pressed/released) pada GPIO 16.
- Debounce sensor: 50 ms.
- Alarm level dihitung dari durasi sensor pressed.
- Milestones default mode SECONDS:
  - Level 1–15 = 3s, 6s, 9s ... 45s.
- Buzzer indikator pada LED_BUILTIN.
- Online/offline: device dianggap offline jika `timestamp` terakhir > 120 detik.

## Field Data (Dashboard)
- **info**: `name`, `location`, `firmware`
- **status**: `alarmLevel`, `sensorPressed`, `timestamp`, `uptime`, `wifiRSSI`
- **history event**: `deviceId`, `location`, `firmware`, `alarmLevel`, `eventAt`, `wifiRSSI`, `uptimeSeconds`

## Alur Penggunaan di Dashboard
1. Buka tab **Devices** untuk melihat list device dan status realtime.
2. Pilih device untuk melihat detail alarm level, sensor status, dan health.
3. Buka tab **History** untuk melihat loss events per shift dan export.
4. Admin dapat edit/delete event di history.

## Alert & Tindakan
- **Alarm Level >= 15 (OVERDUE)**:
  - Segera cek tray dan kondisi produk.
  - Evaluasi proses agar exposure tidak melebihi 45 detik.
- **Device offline**:
  - Cek listrik, WiFi, dan sensor.
  - Pastikan timestamp terbaru masuk < 120 detik.

## Troubleshooting
- **Alarm level naik terus** -> Periksa sensor stuck “pressed” atau tray tidak bergerak.
- **Device offline** -> Cek koneksi WiFi dan power.
- **History kosong** -> Pastikan device mengirim data dan event logging aktif.

## Spesifikasi Teknis (Firmware V1)
- Sensor: GPIO 16, debounce 50 ms.
- Buzzer: LED_BUILTIN.
- Mode default: SECONDS (3–45 detik).
- Alarm beep:
  - Level < 15: beep cepat (75 ms on/off).
  - Level >= 15: continuous mode (toggle tiap 1000 ms).
- Serial debug:
  - `STATUS`, `MEMSIZE`, `HELP`.

## FAQ
Q: Kenapa level 15 dianggap critical?
A: Karena durasi exposure mencapai 45 detik, berisiko menurunkan kualitas (tekstur/crispness).

Q: Bagaimana cara menentukan alarm level?
A: Firmware menghitung durasi sensor pressed dan menaikkan level tiap 3 detik.

Q: Apa arti sensor status pressed/released?
A: Pressed berarti tray sedang terdeteksi, released berarti tray tidak terdeteksi.

## Referensi UI
- components/dashboard/tray-watcher/dashboard.tsx

## Referensi Firmware
- firmware/UPATrayWatcher/UPATrayWatcherV1/UPATrayWatcherV1.ino
- firmware/UPATrayWatcher/UPATrayWatcherV1/Config.h
- firmware/UPATrayWatcher/UPATrayWatcherV1/Hardware.ino
- firmware/UPATrayWatcher/UPATrayWatcherV1/Comms.ino
- firmware/UPATrayWatcher/UPATrayWatcherV1/Alarm.ino
- firmware/UPATrayWatcher/UPATrayWatcherV1/Sensor.ino

## Catatan Pemeliharaan
- Terakhir diperbarui: 2026-02-05
- Pemilik konten: Engineering R&D
