# UPATrayWatcherV5

Firmware ini memantau alur tray wafer dari sensor S1 ke S2. Node membaca sensor, Bridge meneruskan data ke Firebase, dan Repeater memperluas mesh saat jarak antar ESP32 terlalu jauh.

Versi V5 memakai sensor analog ADC. Tidak ada VL53L0X, I2C, atau simulation mode di firmware aktif ini.

## Struktur Firmware

```text
UPATrayWatcherV5/
├── UPATrayWatcherV5Bridge/    # Gateway mesh ke Firebase
├── UPATrayWatcherV5Node/      # Node sensor dan output alarm
├── UPATrayWatcherV5Repeater/  # Repeater mesh
├── generate_littlefs_images.py
├── IK_OPERATOR.md
└── README.md
```

## Arsitektur Sistem

```text
Node sensor 1..N
  └─ mesh UPA-TrayWatcher
       ├─ Repeater opsional
       └─ Bridge
            ├─ WiFi station
            ├─ Firebase RTDB
            └─ Firestore history
```

### Bridge

Bridge menerima status node lewat mesh, menulis status node ke Firebase RTDB, membaca command dari RTDB, lalu mengirim command ke node lewat mesh.

Bridge juga mengirim heartbeat dirinya sendiri ke RTDB. Dashboard memakai heartbeat ini untuk menampilkan status gateway.

### Node

Node membaca dua sensor analog, DHT22, menjalankan logika slot tray, mengontrol buzzer, relay indikator, dan lampu. Node tidak tahu path Firebase. Node hanya mengirim JSON ke Bridge dan menerima command mesh.

### Repeater

Repeater hanya menjalankan mesh loop. Repeater tidak membaca sensor, tidak terhubung ke Firebase, dan tidak menyimpan data produksi.

## Posisi Sensor

```text
arah tray

masuk           meja / jalur tray                  keluar
  |                                                   |
  v                                                   v
+---------+                  +---------+         +---------+
|         |                  |         |         |         |
|   S1    |  ------------->  |   S2    |  ---->  |  OUT    |
|         |                  |         |         |         |
+---------+                  +---------+         +---------+

S1 = sensor analog 1 di GPIO34
S2 = sensor analog 2 di GPIO35
```

Timer mengikuti tray. Saat tray pindah dari S1 ke S2, timer dari S1 ikut pindah ke S2.

## Hardware Node

| Fungsi | Pin |
| --- | --- |
| Config button | GPIO14 |
| Config LED | GPIO27 |
| DHT22 data | GPIO25 |
| Sensor analog S1 | GPIO34 |
| Sensor analog S2 | GPIO35 |
| Relay buzzer | GPIO33 |
| Relay indikator | GPIO26 |
| Relay lampu S1 | GPIO32 |
| Relay lampu S2 | GPIO16 |

Node memakai ADC 12-bit dengan range 0 sampai 4095. Default threshold deteksi tray adalah `2000`. Default invert sensor aktif, jadi nilai ADC `>= 2000` dianggap tray terdeteksi.

## Hardware Bridge dan Repeater

| Fungsi | Pin |
| --- | --- |
| Config button | GPIO14 |
| Config LED | GPIO27 |

Bridge memakai WiFi station untuk koneksi internet. Node dan Repeater tidak memakai WiFi station saat operasi normal.

## Default Mesh dan WiFi

| Role | Mesh prefix | Mesh password | Port | Channel | WiFi station |
| --- | --- | --- | --- | --- | --- |
| Bridge | `UPA-TrayWatcher` | `12345678` | `5555` | `2` | SSID `S22`, password `00000000` |
| Node | `UPA-TrayWatcher` | `12345678` | `5555` | `2` | Tidak ada |
| Repeater | `UPA-TrayWatcher` | `12345678` | `5555` | `2` | Tidak ada |

Default compile-time Node Device ID adalah `device-0`.

Bridge punya `DEFAULT_BRIDGE_ID` bernilai `bridge-0`, tetapi saat NVS kosong firmware mengisi `bridgeDevId` dengan format MAC `BR-XXXXXX`. Ubah lewat portal atau serial jika ingin ID seperti `bridge-0`.

## Multi-Gateway

Setiap Bridge punya `bridgeDevId`. Dashboard memakai ID ini sebagai namespace gateway.

Struktur RTDB aktif:

```text
/projects/UPATrayWatcher/
  gateways/
    {bridgeDevId}/
      status
      devices/
        {deviceId}/
          status
          control
          info
      commands
```

Beberapa Bridge boleh berjalan bersamaan selama `bridgeDevId` berbeda. Node dengan `deviceId` sama tetap aman jika berada di gateway berbeda karena path RTDB dipisah oleh `bridgeDevId`.

## Firebase

Bridge menulis data live ke Realtime Database dan event ke Firestore.

### RTDB

| Path | Ditulis oleh | Dipakai untuk |
| --- | --- | --- |
| `/gateways/{bridgeDevId}/status` | Bridge | Status gateway di dashboard |
| `/gateways/{bridgeDevId}/devices/{deviceId}/status` | Bridge | Status node live |
| `/gateways/{bridgeDevId}/devices/{deviceId}/control` | Web dan Bridge | Command, ACK, konfigurasi node |
| `/gateways/{bridgeDevId}/devices/{deviceId}/info` | Web | Line dan lokasi node |
| `/gateways/{bridgeDevId}/commands` | Web dan Bridge | Command level Bridge |

Bridge status dikirim setiap 5 detik. Field utama: `online`, `up`, `rssi`, `fh`, `mfh`, `ip`, `fw`, `ntp`, `nodes`, dan `ts`.

### Firestore

```text
projects/tray-watcher/
  alarmHistory/{eventId}
  resetHistory/{eventId}
  crashLog/{eventId}
```

History masih berada di level project. Data ini tidak memakai `bridgeDevId`.

## Config Portal

Tekan tombol config saat perangkat berjalan:

| Role | Tahan tombol | Aksi |
| --- | --- | --- |
| Bridge | 5 detik | Masuk portal |
| Bridge | 10 detik | Factory reset config dan reset cache |
| Node | 5 detik | Masuk portal |
| Node | 10 detik | Factory reset config |
| Repeater | 5 detik | Masuk portal |
| Repeater | 10 detik | Factory reset config |

Portal juga bisa dibuka lewat serial command `PORTAL`.

| Role | AP SSID | Timeout |
| --- | --- | --- |
| Bridge | `UPA-Config-Bridge-XXXXXXXX` | 5 menit |
| Node | `UPA-Config-Node-{deviceId}` | 10 menit |
| Repeater | `UPA-Config-Repeater-XXXXXXXX` | 5 menit |

### Field Portal Bridge

| Field | Fungsi |
| --- | --- |
| `bridgeDevId` | ID gateway di RTDB |
| `prefix` | Mesh prefix |
| `pass` | Mesh password |
| `port` | Mesh port |
| `chan` | Mesh channel |
| `staSsid` | WiFi station SSID |
| `staPass` | WiFi station password |

### Field Portal Node

Node portal menyediakan halaman status, sensor, timer, control, mesh, dan OTA.

| Field | Fungsi |
| --- | --- |
| `did` | Device ID node |
| `prefix` | Mesh prefix |
| `pass` | Mesh password |
| `port` | Mesh port |
| `chan` | Mesh channel |
| `sendIvl` | Interval kirim status |
| `dhtIvl` | Interval baca DHT22 |
| `detThr` | Threshold ADC |
| `debMs` | Debounce sensor |
| `inv1`, `inv2` | Invert sensor S1 dan S2 |
| `holdMs`, `w1`..`w5` | Timer alarm dan warning |

### Field Portal Repeater

| Field | Fungsi |
| --- | --- |
| `prefix` | Mesh prefix |
| `pass` | Mesh password |
| `port` | Mesh port |
| `chan` | Mesh channel |

## Serial CLI

Semua role menerima command dari Serial Monitor di `115200` baud.

### Command Umum

| Command | Aksi |
| --- | --- |
| `HELP` | Tampilkan command |
| `SHOW CONFIG` | Tampilkan config aktif |
| `SET CONFIG <key> <value>` | Ubah satu config, simpan ke NVS, reboot |
| `RESET CONFIG` | Hapus config role tersebut, reboot |
| `REBOOT` | Reboot perangkat |
| `PORTAL` | Set flag portal, reboot ke config portal |

### Key Bridge

```text
bridgeDevId
prefix
pass
port
chan
staSsid
staPass
```

Contoh:

```text
SET CONFIG bridgeDevId bridge-0
SET CONFIG prefix UPA-TrayWatcher-LineA
SET CONFIG staSsid S22
SET CONFIG staPass 00000000
```

### Key Node

```text
did
prefix
pass
port
chan
```

Contoh:

```text
SET CONFIG did device-0
SET CONFIG prefix UPA-TrayWatcher-LineA
```

### Key Repeater

```text
prefix
pass
port
chan
```

Contoh:

```text
SET CONFIG prefix UPA-TrayWatcher-LineA
SET CONFIG chan 2
```

## Timer dan Warning

| Nilai | Default |
| --- | --- |
| Warning 1 | 7 menit |
| Warning 2 | 8 menit |
| Warning 3 | 9 menit |
| Warning 4 | 10 menit |
| Warning 5 | 11 menit |
| Hold alarm | 12 menit |

Urutan timer wajib valid:

```text
0 < w1 < w2 < w3 < w4 < w5 < holdMs
```

Jika nilai di NVS tidak valid saat boot, Node memakai default produksi.

Warning berbunyi sekali di setiap threshold. Alarm final berulang sampai tray keluar atau timer timeout hilang.

## Cara Kerja Slot

Node melacak tray sebagai dua slot, bukan hanya dua sensor mentah.

| Slot | Arti |
| --- | --- |
| S1 | Tray masuk atau berada di area sensor S1 |
| S2 | Tray sudah pindah ke area sensor S2 |

Alur utama:

```text
1. S1 OFF -> ON
   Slot S1 terisi, timer mulai dari 0.

2. S1 ON -> OFF dan S2 ON
   Timer S1 pindah ke S2 jika S2 belum ditempati tray lain.

3. S1 ON -> OFF dan S2 OFF
   Node menyimpan pending transfer selama 15 detik.

4. S2 OFF -> ON saat pending transfer valid
   Timer S2 memakai start time dari S1.

5. S2 ON -> OFF
   Slot S2 kosong, timer selesai.
```

Jika tray muncul langsung di S2, Node tetap membuat slot S2 dengan timer baru. Jika S1 dan S2 aktif saat boot, Node membuat dua slot independen.

## Pola Buzzer dan Output

| Kondisi | Pattern |
| --- | --- |
| Warning 1 | 1 beep, lalu berhenti |
| Warning 2 | 2 beep, lalu berhenti |
| Warning 3 | 3 beep, lalu berhenti |
| Warning 4 | 4 beep, lalu berhenti |
| Warning 5 | 5 beep, lalu berhenti |
| S1 timeout | Grup 3 beep, jeda 800 ms, ulang |
| S2 timeout | Grup double-beep, jeda 800 ms, ulang |
| S1 dan S2 timeout | Grup triple-beep, jeda 800 ms, ulang |

Relay lampu S1 mengikuti timeout S1. Relay lampu S2 mengikuti timeout S2. Relay indikator berkedip satu kali untuk S1 dan dua kali untuk S2. S2 punya prioritas karena posisinya lebih dekat ke output proses.

## Mute dan Locate

Dashboard dapat mengirim command mute ke node:

| Command | Efek |
| --- | --- |
| Mute 5 menit, 15 menit, 30 menit, 1 jam | Output fisik diam sampai durasi selesai |
| Mute forever | Output fisik diam sampai unmute |
| Unmute | Output aktif lagi |

Mute menekan buzzer, indikator, dan lampu. Sensor, alarm logic, status RTDB, dan history tetap berjalan.

Locate menyalakan pola beep dan flash cepat selama 3 detik. Locate tetap berjalan walaupun node sedang mute.

## Crash Log

Node menyimpan konteks crash di RTC memory. Setelah reboot, Node mengirim crash context ke Bridge lewat mesh. Bridge menulis event ke Firestore `crashLog` dan mengirim ACK balik ke Node.

Data crash mencakup boot count, reset reason, uptime, heap, core, program counter, backtrace, dan reason jika tersedia.

## LittleFS Image

Setiap role punya folder `data/` untuk halaman portal. Buat image LittleFS dengan script:

```bash
python3 generate_littlefs_images.py
```

Preset default memakai partition `min_spiffs`. Script membuat file `.littlefs.bin` di setiap folder role.

## Troubleshooting

### Node tidak muncul di dashboard

1. Pastikan Node dan Bridge memakai mesh prefix, password, port, dan channel yang sama.
2. Pastikan Bridge terhubung ke WiFi station.
3. Pastikan `bridgeDevId` Bridge terlihat di RTDB path `/projects/UPATrayWatcher/gateways`.
4. Pastikan Node `did` tidak kosong.

### Gateway stale

1. Cek WiFi station Bridge.
2. Cek Firebase credential di `Config.h` Bridge.
3. Buka Serial Monitor Bridge dan jalankan `SHOW CONFIG`.
4. Pastikan Bridge menulis status setiap 5 detik.

### Command dari dashboard tidak ACK

1. Pastikan Node masih terkoneksi mesh ke Bridge.
2. Pastikan command dikirim ke gateway yang sama dengan Node.
3. Cek `deviceId` Node dan path RTDB `control`.
4. Cek Serial Monitor Bridge untuk log `CFG`, `CMD`, atau timeout.

### Perangkat masih memakai ID lama

NVS mempertahankan ID lama setelah firmware baru di-flash. Ubah lewat portal, serial `SET CONFIG`, atau factory reset.

Contoh:

```text
SET CONFIG bridgeDevId bridge-0
SET CONFIG did device-0
```
