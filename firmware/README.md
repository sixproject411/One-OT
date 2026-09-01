# Firmware OT-UPA-Insight

ESP32 mesh untuk tray dan cooler. Bridge hubung mesh ke Firebase, Node baca sensor, Repeater perluas jangkauan.

Dashboard web di `features/tray-watcher` dan `features/cooler-monitor` baca data live dari Realtime Database yang Bridge tulis.

---

## Daftar Perangkat

| Perangkat | Versi Aktif | Role | Path | Status |
|-----------|-------------|------|------|--------|
| UPATrayWatcher | V5 | Bridge, Node, Repeater | `UPATrayWatcher/UPATrayWatcherV5/` | aktif |
| UPACoolerMonitor | V4 | Bridge, Node, Repeater | `UPACoolerMonitor/UPACoolerMonitorV4/` | aktif |
| UPABiscuitCounter | V1-V3 | single | `deprecated/UPABiscuitCounter/` | deprecated |
| UPAEnergyMonitoring | V0-V1 | single | `deprecated/UPAEnergyMonitoring/` | deprecated |

V5 dan V4 adalah firmware yang kamu flash sekarang. Folder `deprecated/` simpan riwayat V0-V3 untuk referensi. Jangan flash deprecated ke produksi tanpa review.

Dokumen per perangkat simpan detail lengkap:

- `UPATrayWatcher/UPATrayWatcherV5/README.md`: pin, mesh default, RTDB path, portal, timer slot, buzzer, troubleshooting
- `UPATrayWatcher/UPATrayWatcherV5/IK_OPERATOR.md`: instruksi operator produksi V2 (alur 12 menit, arti warning)
- `UPACoolerMonitor/docs/01_WIFI_ROBUSTNESS_TEST_SCENARIOS.md` dan `02_WIFI_FIREBASE_FLOWCHART.md`: skenario uji WiFi dan flowchart
- `arduino-rules.md`: aturan file Arduino 743 baris
- `AGENTS.md`: batasan agent untuk subtree ini

---

## Arsitektur

```mermaid
flowchart TB
    S1["Sensor S1/S2\nGPIO34/35 + DHT22"] --> Node["Node\nbaca ADC, hitung slot,\nkontrol buzzer/relay"]
    Node --> Mesh["Mesh UPA-TrayWatcher\nprefix UPA-TrayWatcher\nport 5555 ch 2"]
    Mesh --> Rep["Repeater\nloop mesh saja"]
    Node --> Bridge["Bridge\nWiFi station S22\nFirebase RTDB/Firestore"]
    Bridge --> RTDB["RTDB\n/projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/..."]
    RTDB --> Web["Web Dashboard\nTray Watcher / Cooler Monitor\nfeatures/*"]
    Bridge --> Hist["Firestore\n alarmHistory / resetHistory / crashLog"]
```

- Node tidak tahu path Firebase. Node kirim JSON ke Bridge lewat mesh, Bridge tulis ke RTDB.
- Repeater hanya ikut mesh, tidak baca sensor dan tidak tulis Firebase.
- Beberapa Bridge boleh hidup bersama selama `bridgeDevId` berbeda. Node dengan `deviceId` sama tetap aman karena RTDB namespace pakai `bridgeDevId`.

RTDB path aktif `UPATrayWatcherV5/README.md`:

```
projects/UPATrayWatcher/
  gateways/{bridgeDevId}/
    status
    devices/{deviceId}/
      status
      control
      info
    commands
```

Bridge kirim status tiap 5 detik: `online`, `up`, `rssi`, `ip`, `fw`, `nodes`, `ts`.

---

## Hardware Ringkas

Detail pin lengkap ada di per-device README. Ringkasan root untuk cek cepat.

### UPATrayWatcher V5 Node

| Fungsi | Pin |
|--------|-----|
| Config button | GPIO14 |
| Config LED | GPIO27 |
| DHT22 data | GPIO25 |
| Sensor analog S1 | GPIO34 |
| Sensor analog S2 | GPIO35 |
| Relay buzzer | GPIO33 |
| Relay indikator | GPIO26 |
| Relay lampu S1 | GPIO32 |
| Relay lampu S2 | GPIO16 |

ADC 12-bit 0-4095, threshold default 2000, invert aktif. Timer warning di 7, 8, 9, 10, 11 menit, hold alarm 12 menit. Urutan harus `0 < w1 < w2 < w3 < w4 < w5 < holdMs`.

### Bridge dan Repeater

| Fungsi | Pin |
|--------|-----|
| Config button | GPIO14 |
| Config LED | GPIO27 |

Bridge pakai WiFi station, Node dan Repeater tidak pakai WiFi saat operasi normal.

### Default Mesh dan WiFi

| Role | Mesh prefix | Mesh pass | Port | Channel | WiFi station |
|------|-------------|-----------|------|---------|--------------|
| Bridge | UPA-TrayWatcher | 12345678 | 5555 | 2 | SSID S22 pass 00000000 |
| Node | UPA-TrayWatcher | 12345678 | 5555 | 2 | tidak ada |
| Repeater | UPA-TrayWatcher | 12345678 | 5555 | 2 | tidak ada |

`deviceId` default `device-0`, `bridgeDevId` default `bridge-0` tapi firmware isi `BR-XXXXXX` dari MAC saat NVS kosong.

### UPACoolerMonitor V4

Hardware Node dan Bridge pakai GPIO yang sama untuk button dan LED (14/27). Cooler Node baca status LED cooler dan kontrol pulse power, bukan sensor tray. Detail pin ada di `UPACoolerMonitorV4/Node/Config.h` dan `Bridge/Config.h`.

---

## Software Dependencies

### Board dan IDE

- Arduino IDE 2.x
- Board package `esp32` by Espressif (Boards Manager URL `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`)
- Flash baud 115200 untuk Serial Monitor

### Library

Library vendor ada di `UPATrayWatcher/libraries/` dan `UPACoolerMonitor/libraries/` (READ-ONLY). Jangan edit file di sana. Kamu tambah library baru dengan struktur Arduino standard jika perlu, tapi jangan patch yang ada.

| Library | Dipakai untuk | Catatan |
|---------|---------------|---------|
| Painless_Mesh / UPAMesh | Mesh antar Bridge/Node/Repeater | UPATrayWatcher V5 pakai UPAMesh |
| FirebaseClient, FirebaseJson, ESP_SSLClient | Tulis RTDB dan Firestore dari Bridge | hanya Bridge |
| ESP_Async_WebServer, Async_TCP | Config portal web | semua role |
| ArduinoJson | JSON mesh dan config | semua role |
| DHT_sensor_library, Adafruit_Unified_Sensor | Baca DHT22 | Node |
| ESP32_SoftWire, VL53L0X | I2C legacy | deprecated V2 saja, V5 tidak pakai |
| TaskScheduler | Jadwal tugas Bridge | Bridge |

Kamu install tambahan lewat Library Manager jika board package belum bawa. Include library harus dari file `.ino` atau header `.h` yang `.ino` include. Include dari `.cpp` saja tidak terdeteksi `arduino-rules.md`.

---

## Struktur Folder

```
firmware/
├── README.md                    # file ini: peta root
├── AGENTS.md                    # batasan agent subtree
├── arduino-rules.md             # aturan .ino 743 baris
├── UPATrayWatcher/
│   ├── UPATrayWatcherV5/        # aktif
│   │   ├── UPATrayWatcherV5Bridge/  # .ino + Config.h + Mesh/Firebase + data/
│   │   ├── UPATrayWatcherV5Node/    # .ino + SensorAnalog/DHT/Buzzer/Relay + data/
│   │   ├── UPATrayWatcherV5Repeater/
│   │   ├── generate_littlefs_images.py
│   │   ├── README.md
│   │   └── IK_OPERATOR.md
│   ├── deprecated/              # V0-V4 arsip
│   ├── docs/                    # flowchart dan test scenario
│   ├── libraries/               # vendor READ-ONLY
│   └── testing/
├── UPACoolerMonitor/
│   ├── UPACoolerMonitorV4/      # aktif Bridge/Node/Repeater
│   ├── deprecated/              # V0-V3 arsip
│   └── docs/                    # WiFi robustness + flowchart
└── deprecated/
    ├── UPABiscuitCounter/       # V1-V3
    ├── UPAEnergyMonitoring/     # V0-V1
    └── USBDrivers/              # CH34x, CP210x
```

Aturan Arduino yang sering salah: file utama `.ino` harus sama dengan nama folder `UPATrayWatcherV5Bridge/UPATrayWatcherV5Bridge.ino`. Semua file `.ino` lain harus di folder yang sama, tidak di subfolder. File `.h` dan `.cpp` boleh di subfolder `src/`.

---

## Instalasi

### 1. Siapkan IDE

1. Pasang Arduino IDE 2.x dari arduino.cc.
2. Buka File, Preferences, tambah Board Manager URL untuk esp32.
3. Buka Boards Manager, cari `esp32`, install.
4. Pilih board `ESP32 Dev Module`.

### 2. Siapkan Library

Library vendor sudah ada di repo, kamu tidak perlu install manual untuk V5/V4. Jika kamu tambah board baru, buka Sketch, Include Library, Manage Libraries, cari nama di tabel di atas, install versi yang diminta.

### 3. Build dan Flash

Buka file utama per role di Arduino IDE, lalu Upload.

- Bridge: `UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Bridge/UPATrayWatcherV5Bridge.ino`
- Node: `UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node/UPATrayWatcherV5Node.ino`
- Repeater: `UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Repeater/UPATrayWatcherV5Repeater.ino`
- Cooler: `UPACoolerMonitor/UPACoolerMonitorV4/Bridge/Bridge.ino` dan seterusnya

Alternatif CLI:

```bash
arduino-cli compile --fqbn esp32:esp32:esp32 UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node
arduino-cli upload -p /dev/ttyUSB0 --fqbn esp32:esp32:esp32 UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node
```

### 4. LittleFS

Setiap role punya folder `data/` untuk portal. Bentuk image LittleFS jika kamu ubah `data/index.html`:

```bash
python3 UPATrayWatcher/UPATrayWatcherV5/generate_littlefs_images.py
```

Script buat file `.littlefs.bin` per role dengan partisi `min_spiffs`.

---

## Konfigurasi

Kamu punya dua jalur konfigurasi: Config Portal (AP web) dan Serial CLI. Keduanya simpan ke NVS.

### Config Portal

Tahan tombol config saat perangkat hidup:

| Role | Tahan 5 detik | Tahan 10 detik |
|------|---------------|----------------|
| Bridge | masuk portal | factory reset config dan cache |
| Node | masuk portal | factory reset config |
| Repeater | masuk portal | factory reset config |

SSID portal mengikuti role: `UPA-Config-Bridge-XXXXXX` timeout 5 menit, `UPA-Config-Node-{deviceId}` timeout 10 menit, `UPA-Config-Repeater-XXXXXX` timeout 5 menit. Buka Serial Monitor dan kirim `PORTAL` untuk paksa masuk portal.

Field Bridge: `bridgeDevId`, `prefix`, `pass`, `port`, `chan`, `staSsid`, `staPass`. Field Node: `did`, `prefix`, `pass`, `port`, `chan`, `sendIvl`, `dhtIvl`, `detThr`, `debMs`, `inv1` `inv2`, `holdMs` `w1` sampai `w5`. Repeater hanya 4 field mesh.

### Serial CLI

Buka Serial Monitor 115200 baud.

| Command | Aksi |
|---------|------|
| `HELP` | tampilkan daftar command |
| `SHOW CONFIG` | tampilkan config aktif |
| `SET CONFIG <key> <value>` | ubah satu key, simpan NVS, reboot |
| `RESET CONFIG` | hapus config role tersebut, reboot |
| `REBOOT` | reboot |
| `PORTAL` | set flag portal, reboot ke portal |

Contoh:

```
SET CONFIG bridgeDevId bridge-0
SET CONFIG prefix UPA-TrayWatcher-LineA
SET CONFIG staSsid S22
SET CONFIG did device-0
```

### Penting tentang NVS

Flash firmware baru tidak hapus NVS. ID lama `bridge-0` atau `device-0` tetap tersimpan. Ubah lewat portal atau `SET CONFIG` jika kamu butuh ID baru. Factory reset hapus NVS untuk role tersebut.

---

## Cara Pakai

1. Flash Bridge, Node, Repeater dengan versi yang sama (V5 untuk tray, V4 untuk cooler).
2. Hidupkan Bridge dulu, tunggu heartbeat masuk RTDB di `gateways/{bridgeDevId}/status`.
3. Hidupkan Node, cek dashboard muncul di gateway yang sama.
4. Cek Serial Monitor tiap perangkat: mesh join log, `SHOW CONFIG` cocok antar role untuk prefix, pass, port, channel.
5. Uji sensor Node: tutup S1, lihat timer mulai; pindah ke S2, lihat timer ikut pindah.

---

## Troubleshooting

| Masalah | Cek |
|---------|-----|
| Node tidak muncul di dashboard | prefix, pass, port, channel sama antara Node dan Bridge. Bridge sudah connect WiFi station. `bridgeDevId` terlihat di RTDB `gateways`. `did` tidak kosong. |
| Gateway stale | WiFi Bridge putus, credential Firebase salah di `Bridge/Config.h`, cek `SHOW CONFIG` dan log Bridge tiap 5 detik. |
| Command dari dashboard tidak ACK | Node masih mesh ke Bridge yang sama. Kirim bukan cross-gateway. Cek `deviceId` dan path `control`. Lihat log Bridge `CFG` atau `CMD`. |
| Perangkat pakai ID lama | NVS masih simpan ID lama. Ubah lewat portal atau `SET CONFIG bridgeDevId` lalu reboot, atau factory reset 10 detik. |
| Buzzer tetap bunyi setelah tray keluar | Area S1 atau S2 masih terhalang benda atau threshold ADC salah. Bersihkan area, cek `detThr`. |
| LittleFS portal tidak muncul | Image belum di-flash. Jalankan `generate_littlefs_images.py` dan upload LittleFS. |

---

## Batasan dan Keamanan

- Jangan import `firmware/` ke web app. Web dan firmware build terpisah `AGENTS.md`.
- Jangan edit file di `libraries/` vendor. Tambah library baru saja jika perlu.
- Jangan commit `.env` atau credential Firebase asli. Pakai placeholder di `Config.h`.
- Deprecated `UPABiscuitCounter` dan `UPAEnergyMonitoring` hanya arsip. Jangan merge ke active tanpa review.

---

## Lisensi

Internal. PT Ultra Prima Abadi (OT Group). Kamu tidak sebar firmware ini ke luar perusahaan.

---

## Kontak

- Departemen: Engineering (Project/R&D), PT Ultra Prima Abadi, Pandaan
- Untuk masalah lapangan, rujuk `IK_OPERATOR.md` dulu, lalu hubungi teknisi lewat channel internal.
