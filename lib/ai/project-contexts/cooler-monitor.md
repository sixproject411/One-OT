# Cooler Monitor

## ID Proyek
- projectId: cooler-monitor

## Ringkasan
Cooler Monitor adalah sistem monitoring AC/cooling room berbasis IoT untuk memantau status unit, mendeteksi alarm, dan menyediakan kontrol daya jarak jauh melalui relay pulse. Dashboard menampilkan status realtime, histori fault, dan pengaturan kontrol.

## Alias/Penyebutan Umum
- cooler monitor
- cooler-monitor
- pendingin
- suhu
- temperature
- cooling system
- AC controller

## Fitur Utama
- Realtime status unit (LED state: on/off/blink) + online/offline.
- Detail per device: nama, lokasi, firmware, indikator alarm.
- Alarm/fault detection saat LED blink, plus rekomendasi tindakan di UI.
- Remote control: virtual power button (relay pulse) dengan cooldown dan timeout.
- History & Fault Events: log kejadian blink, dikelompokkan per shift produksi.
- Export history ke Excel (current view / all history).
- Admin tools: edit/delete event history dan konfigurasi kontrol device.

## Data & Sensor
- Sumber status utama: feedback LED controller (digital GPIO atau analog ADC).
- Mode feedback:
  - Digital (GPIO), default.
  - Analog (ADC) dengan threshold.
- LED state mapping:
  - `on` = AC running
  - `off` = unit powered down
  - `blink` = alarm/fault
- Status update ke backend setiap ~2 detik.
- Online/offline di dashboard dihitung dari `timestamp` terakhir (offline jika > 120 detik).

## Field Data (Backend)
**Realtime Database**
- `/projects/UPACoolerMonitor/devices/{deviceId}/info`
  - `name`, `location`, `firmware`
- `/projects/UPACoolerMonitor/devices/{deviceId}/status`
  - `ledState` (`on` | `off` | `blink`)
  - `timestamp` (epoch ms)
- `/projects/UPACoolerMonitor/devices/{deviceId}/control`
  - `state` (1 = trigger pulse, otomatis reset ke 0)
  - `pulseMs` (durasi relay)
  - `feedbackMode` (0 digital / 1 analog)
  - `feedbackThreshold` (ADC threshold)

**Firestore (History)**
- `projects/cooler-monitor/history/{eventId}`
  - `deviceId`, `location`, `firmware`
  - `ledState` (blink)
  - `eventAt` (timestamp)
  - `wifiRSSI`, `uptimeSeconds`

Catatan: History event dibuat saat state berubah ke `blink`.

## Alur Penggunaan di Dashboard
1. Buka tab **Devices** untuk melihat list unit dan status realtime.
2. Pilih device untuk detail status, alarm, dan kontrol.
3. Jika perlu, gunakan **Power Button** (relay pulse) untuk trigger AC.
4. Buka tab **History** untuk melihat kejadian alarm per shift dan export data.
5. Admin: gunakan tab **Settings** untuk atur pulse, feedback mode, dan timeout.

## Alert & Tindakan
- **LED blink (alarm/fault)**
  - Cek suplai daya AC.
  - Periksa display/controller fisik untuk error code.
  - Verifikasi suhu ruangan secara manual.
- **Device offline**
  - Cek koneksi listrik dan WiFi device.
  - Pastikan timestamp terakhir tidak lebih dari 120 detik.
- **Control timeout**
  - Pastikan device online dan jaringan stabil.
  - Ulangi command setelah cooldown selesai.

## Troubleshooting
- **Unit tidak muncul** -> Pastikan device online, LED WiFi menyala, dan sudah publish info.
- **Status tidak update** -> Cek koneksi internet device dan RTDB.
- **Alarm muncul terus** -> Cek kondisi AC, pastikan feedback LED tidak stuck blink.
- **Power button gagal** -> Cek offline status atau cooldown/timeout di UI.

## Spesifikasi Teknis (Firmware V1)
- MCU: ESP32 (WiFi)
- Pin utama:
  - Feedback digital: GPIO 13
  - Feedback analog: ADC 32
  - Relay: GPIO 27
  - LED WiFi: GPIO 2
  - Tombol portal: GPIO 16
- Default:
  - Relay pulse: 200 ms (max 5000 ms)
  - Feedback threshold: 2000 (max 4095)
  - Control poll: 1000 ms
  - Status upload: 2000 ms
  - Control reset: 10.000 ms
- Deteksi blink:
  - Debounce 80 ms, stable 3000 ms
  - Window 3000 ms dengan 4 toggle untuk dianggap error

## FAQ
Q: Kenapa status `blink` dianggap alarm?
A: Firmware mendeteksi pola blink pada feedback LED controller dan mengirim `ledState=blink`, lalu UI menandai kondisi fault.

Q: Kenapa device dianggap offline?
A: Dashboard menilai offline jika `timestamp` terakhir lebih dari 120 detik.

Q: Apa bedanya digital vs analog feedback?
A: Digital membaca level GPIO, sedangkan analog memakai ADC dengan threshold yang bisa diatur.

## Referensi UI
- components/dashboard/cooler-monitor/dashboard.tsx

## Referensi Firmware
- firmware/UPACoolerMonitor/UPACoolerMonitorV1/UPACoolerMonitorV1.ino
- firmware/UPACoolerMonitor/UPACoolerMonitorV1/Config.h
- firmware/UPACoolerMonitor/UPACoolerMonitorV1/Hardware.ino
- firmware/UPACoolerMonitor/UPACoolerMonitorV1/Comms.ino
- firmware/UPACoolerMonitor/UPACoolerMonitorV1/Firebase.ino

## Catatan Pemeliharaan
- Terakhir diperbarui: 2026-02-05
- Pemilik konten: Engineering R&D
