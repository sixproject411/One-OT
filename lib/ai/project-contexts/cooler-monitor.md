# Cooler Monitor

## ID Proyek
- projectId: cooler-monitor

## Ringkasan
Cooler Monitor adalah sistem monitoring AC/cooling room berbasis IoT dengan arsitektur **Mesh Network** (Bridge + Nodes). Sistem ini memantau status unit, mendeteksi alarm, dan menyediakan kontrol daya jarak jauh. Dashboard menampilkan status realtime, histori fault, dan pengaturan kontrol untuk setiap Node dalam jaringan mesh.

## Alias/Penyebutan Umum
- cooler monitor
- cooler-monitor
- pendingin
- suhu
- temperature
- cooling system
- AC controller
- UPA Mesh

## Fitur Utama
- **Arsitektur Mesh**: Menggunakan topologi Mesh (painlessMesh) untuk jangkauan luas tanpa perlu setiap node connect ke WiFi utama.
  - **Bridge**: Gateway yang terhubung ke internet/Firebase.
  - **Node**: Device sensor/kontrol yang terpasang di AC.
  - **Repeater**: Extender jangkauan sinyal mesh.
- **Realtime Monitoring**: Status LED (on/off/blink), nilai ADC, dan status koneksi mesh.
- **Fault Detection**: Mendeteksi pola kedipan (blink) pada LED indikator AC sebagai tanda error.
- **Remote Control**: Virtual power button (relay pulse) via mesh network.
- **History & Analytics**: Log kejadian alarm per shift produksi.
- **Export Data**: Unduh laporan history ke format Excel.
- **Konfigurasi Remote**: Atur durasi pulse, mode feedback (Digital/Analog), dan threshold via dashboard.

## Data & Sensor (Node V4)
- **Sumber Data**: 
  - Feedback Pin (Digital GPIO 13)
  - Analog Pin (ADC 32)
- **Mode Feedback**:
  - **Digital**: Membaca logic High/Low.
  - **Analog**: Membaca voltase ADC dengan threshold yang dapat dikonfigurasi (0-4095).
- **Status Mapping**:
  - `on` = Normal Operation
  - `off` = Unit Powered Down
  - `blink` = Alarm/Fault (terdeteksi via pola toggle signal)

## Field Data (Firebase Realtime Database)
Path Project: `/projects/UPACoolerMonitor/devices/{deviceId}`

1. **Info** (`/info`)
   - `name`: Nama device (e.g., "Cooler Monitor A1")
   - `location`: Lokasi (e.g., "Cooler Room")
   - `firmware`: Versi firmware (e.g., "4.0.0")

2. **Status** (`/status`)
   - `ledState`: Status visual (`on`, `off`, `blink`)
   - `timestamp`: Waktu update terakhir (epoch ms)
   - `raw`: Nilai digital raw (0/1)
   - `adc`: Nilai analog raw (0-4095)

3. **Control** (`/control`)
   - `state`: Trigger relay (1 = pulse)
   - `pulseMs`: Durasi pulse relay (ms)
   - `feedbackMode`: 0 (Digital) / 1 (Analog)
   - `feedbackThreshold`: Batas trigger untuk mode Analog
   - `feedbackActiveLevel`: Logic level aktif (0=Low, 1=High)
   - `lastRequestedAt`: Timestamp request terakhir
   - `lastAckedAt`: Timestamp acknowledge dari device

## Field Data (Firestore History)
Collection: `projects/cooler-monitor/history`
- `deviceId`: ID unik device
- `eventAt`: Timestamp kejadian
- `ledState`: Tipe event (`blink`)
- `location`: Lokasi saat kejadian
- `firmware`: Versi firmware saat kejadian
- `wifiRSSI`: Kekuatan sinyal (diukur dari Bridge)
- `uptimeSeconds`: Waktu nyala device

## Alur Kerja Mesh & Kontrol
1. **User** menekan tombol Power di Dashboard.
2. **Dashboard** menulis ke path `/control` di Firebase RTDB.
3. **Bridge** (ESP32 Gateway) mendeteksi perubahan di Firebase.
4. **Bridge** mengirim pesan JSON `control` ke **Node** target via jaringan Mesh.
5. **Node** menerima pesan, mengaktifkan Relay (Pulse), dan mengirim balikan `ack`.
6. **Bridge** mengupdate `lastAckedAt` di Firebase setelah menerima konfirmasi.

## Spesifikasi Teknis (Firmware V4)
- **Platform**: ESP32 (painlessMesh)
- **Role**:
  - **Bridge**: Koneksi WiFi ke Internet + Mesh Root.
  - **Node**: Koneksi Mesh only + Kontrol Hardware.
- **Pin Mapping (Node V4)**:
  - Feedback Digital: GPIO 13
  - Feedback Analog: GPIO 32
  - Relay Control: GPIO 27
  - WiFi/Status LED: GPIO 2
- **Mesh Config**:
  - Prefix: `UPAMesh`
  - Port: `5555`
- **Default Settings**:
  - Relay Pulse: 200 ms (Max 5000 ms)
  - Feedback Threshold: 2000
  - Blink Detection: Window 3000ms, 4 toggles

## Referensi File
**Frontend**:
- `@components/dashboard/cooler-monitor/dashboard.tsx`: UI Utama

**Firmware (V4)**:
- `@firmware/UPACoolerMonitor/UPACoolerMonitorV4/Bridge/`: Gateway logic
- `@firmware/UPACoolerMonitor/UPACoolerMonitorV4/Node/`: Device logic
  - `Hardware.ino`: Sensor & Relay handling
  - `Control.ino`: Remote command processing
  - `Mesh.ino`: Komunikasi mesh
- `@firmware/UPACoolerMonitor/UPACoolerMonitorV4/Repeater/`: Range extender

## FAQ
**Q: Bagaimana jika Node offline tapi Bridge online?**
A: Dashboard akan menampilkan Node sebagai offline karena status timestamp tidak diperbarui, meskipun Bridge masih terhubung ke internet.

**Q: Apakah semua Node perlu password WiFi?**
A: Tidak. Hanya **Bridge** yang menyimpan SSID & Password WiFi (dikompres dalam `Config.h`). Node berkomunikasi via protokol mesh independen.

**Q: Apa fungsi mode Analog?**
A: Untuk mendeteksi sinyal feedback yang voltasenya tidak standar (bukan murni 3.3V/0V), misalnya sinyal 1.8V yang mungkin tidak terbaca sebagai HIGH oleh input digital biasa.

## Catatan Pemeliharaan
- **Versi Dokumen**: 2.0 (Updated for V4 Firmware)
- **Terakhir diperbarui**: 2026-02-10
