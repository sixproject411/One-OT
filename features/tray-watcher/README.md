# Tray Watcher Web Feature

Dashboard web untuk sistem monitoring tray wafer. Feature ini membaca data dari Firebase Realtime Database dan Firestore yang ditulis oleh firmware Bridge, menampilkan status live gateway dan node, mengirim command ke node lewat RTDB, serta menyimpan dan menampilkan history alarm, reset, dan crash log di Firestore.

## Struktur

```text
features/tray-watcher/
├── index.ts                              # Ekspor 3 komponen utama
├── data/
│   ├── realtime.ts                       # RTDB subscriptions + control commands
│   ├── history.ts                        # Firestore alarm & reset history
│   └── crash-log.ts                      # Firestore crash log
└── ui/
    ├── dashboard.tsx                     # Dashboard project: list semua gateway
    ├── tray-watcher-dashboard-utils.ts   # Helper format waktu, alarm, judul slot
    ├── tray-watcher-gateway-detail.tsx   # Detail 1 gateway: device list + settings bridge
    ├── tray-watcher-node-detail.tsx      # Detail 1 node: 4 tab (Sensor, Config, History, Crash)
    ├── tray-watcher-config-dialog.tsx    # Dialog kirim config timer/sensor ke node
    ├── tray-watcher-settings-tab.tsx     # Tab settings node: konfigurasi timer, sensor, warning
    ├── tray-watcher-history-tab.tsx      # Tab history: alarm + reset events per node
    ├── tray-watcher-crash-log-tab.tsx    # Tab crash log: backtrace + addr2line command
    ├── tray-watcher-production-table.tsx # Tabel status produksi slot S1/S2
    ├── tray-watcher-detail-sheet.tsx     # Sheet detail untuk satu event history
    └── tray-watcher-node-selector.tsx    # Dropdown pilih node
```

## Komponen

### Exported Components

Feature ini mengekspor tiga komponen dari `index.ts`:

| Komponen | Route | Fungsi |
| --- | --- | --- |
| `TrayWatcherDashboard` | `/projects/[id]` | Menampilkan semua gateway yang terdaftar di RTDB. Setiap gateway menunjukkan jumlah node online, status NTP, RSSI, dan uptime. |
| `TrayWatcherGatewayDetail` | `/projects/[id]/[gatewayId]` | Menampilkan detail satu gateway: daftar node, status bridge, pengaturan gateway (name, location), dan tombol reboot/reset history. |
| `TrayWatcherNodeDetail` | `/projects/[id]/[gatewayId]/[nodeId]` | Menampilkan detail satu node dengan 4 tab: Sensor (status live), Config (kirim perubahan konfigurasi), History (alarm + reset events), Crash Log. |

### Komponen Pendukung

Komponen-komponen ini tidak diekspor langsung. Komponen utama memanggilnya secara internal.

| Komponen | Dipakai oleh | Fungsi |
| --- | --- | --- |
| `TrayWatcherDashboardUtils` | Semua komponen UI | Format waktu (detik ke menit:detik), judul alarm (S1/S2/Warning), level severity, format uptime. |
| `TrayWatcherConfigDialog` | `TrayWatcherNodeDetail` | Dialog modal untuk mengubah konfigurasi timer (`holdMs`, `w1`..`w5`) dan sensor (`sendIvl`, `dhtIvl`, `detThr`, `debMs`, `inv1`, `inv2`). Mengirim ke RTDB `control` path. |
| `TrayWatcherSettingsTab` | `TrayWatcherNodeDetail` | Menampilkan dan mengedit pengaturan node: timer alarm, warning thresholds, interval kirim, interval DHT, threshold ADC, invert sensor. |
| `TrayWatcherHistoryTab` | `TrayWatcherNodeDetail` | Menampilkan history alarm dan reset dari Firestore. Alarm menggunakan real-time listener (`onSnapshot`). Reset menggunakan one-shot (`getDocs`). |
| `TrayWatcherCrashLogTab` | `TrayWatcherNodeDetail` | Menampilkan crash log dari Firestore. Setiap event menunjukkan backtrace, program counter, reset reason, heap info, dan command `addr2line` untuk decode. |
| `TrayWatcherProductionTable` | `TrayWatcherGatewayDetail` | Tabel kompak yang menampilkan status produksi semua node: slot S1/S2, durasi hold, alarm level, suhu, kelembaban. |
| `TrayWatcherDetailSheet` | `TrayWatcherHistoryTab`, `TrayWatcherCrashLogTab` | Sheet detail yang muncul saat user klik satu event. Menampilkan semua field event dan tombol hapus. |
| `TrayWatcherNodeSelector` | `TrayWatcherNodeDetail` | Dropdown untuk berpindah antar node dalam satu gateway tanpa kembali ke halaman gateway. |

## Data Layer

### realtime.ts (650 baris)

File ini menangani semua komunikasi dengan Firebase Realtime Database. Berisi interface TypeScript, fungsi subscribe (real-time), dan fungsi write (command + CRUD).

#### Interfaces

**TrayWatcherNodeStatus** — 25 field status node yang dikirim firmware Node setiap 2 detik:

| Field | Tipe | Arti |
| --- | --- | --- |
| `id` | `number` | Mesh node ID |
| `hw` | `"v4" \| "v5"` | Hardware version |
| `b` | `number` | Boot count |
| `rr` | `number \| undefined` | Reset reason (ESP_RST_* enum) |
| `t` | `number \| null` | Suhu (Celsius) dari DHT22 |
| `h` | `number \| null` | Kelembaban (%) dari DHT22 |
| `d1` | `number` | Nilai ADC sensor S1 (0-4095) |
| `d1Ok` | `boolean` | Sensor S1 berfungsi |
| `d1Err` | `string \| undefined` | Error sensor S1 ("SENSOR" atau "ERROR") |
| `d2` | `number` | Nilai ADC sensor S2 (0-4095) |
| `d2Ok` | `boolean` | Sensor S2 berfungsi |
| `d2Err` | `string \| undefined` | Error sensor S2 |
| `s1` | `boolean` | Slot S1 terisi tray |
| `s2` | `boolean` | Slot S2 terisi tray |
| `s1t` | `number` | Durasi tray di slot S1 (detik) |
| `s2t` | `number` | Durasi tray di slot S2 (detik) |
| `al` | `number` | Pola alarm aktif (0=none, 1=S1, 2=S2, 3=ALL, 4=WARN) |
| `i2c` | `boolean` | Subsystem sensor fault |
| `mu` | `number \| undefined` | Sisa mute (detik), 999999 = forever |
| `fh` | `number \| undefined` | Free heap saat ini (bytes) |
| `mfh` | `number \| undefined` | Minimum free heap tercatat (bytes) |
| `up` | `number` | Uptime (detik) |
| `holdMs` | `number \| undefined` | Timer hold tray (ms) |
| `w1`..`w5` | `number \| undefined` | Warning thresholds 1-5 (ms) |
| `sendIvl` | `number \| undefined` | Interval kirim status (ms) |
| `dhtIvl` | `number \| undefined` | Interval baca DHT22 (ms) |
| `detThr` | `number \| undefined` | Threshold ADC deteksi tray |
| `debMs` | `number \| undefined` | Debounce sensor (ms) |
| `inv1` | `boolean \| undefined` | Invert sensor S1 |
| `inv2` | `boolean \| undefined` | Invert sensor S2 |

**TrayWatcherGatewayStatus** — status bridge yang dikirim setiap 5 detik:

| Field | Tipe | Arti |
| --- | --- | --- |
| `online` | `boolean` | Bridge terhubung Firebase |
| `up` | `number` | Uptime bridge (detik) |
| `rssi` | `number` | WiFi signal strength (dBm) |
| `fh` | `number` | Free heap bridge |
| `mfh` | `number` | Minimum free heap bridge |
| `ip` | `string` | IP address bridge |
| `fw` | `string` | Firmware version |
| `ntp` | `boolean` | NTP time synced |
| `nodes` | `number` | Jumlah node terhubung |
| `prefix` | `string \| undefined` | Mesh prefix |
| `port` | `number \| undefined` | Mesh port |
| `chan` | `number \| undefined` | Mesh channel |

**TrayWatcherControlPayload** — format command yang ditulis web ke RTDB `control` path:

| Field | Tipe | Arti |
| --- | --- | --- |
| `holdMs` | `number` | Timer hold baru |
| `w1`..`w5` | `number` | Warning thresholds baru |
| `sendIvl` | `number` | Interval kirim baru |
| `dhtIvl` | `number` | Interval DHT baru |
| `detThr` | `number` | Threshold ADC baru |
| `debMs` | `number` | Debounce baru |
| `inv1` | `boolean` | Invert S1 baru |
| `inv2` | `boolean` | Invert S2 baru |
| `mute` | `number \| null` | Durasi mute (ms), null = tidak mute |
| `locate` | `number \| null` | 1 = locate, null = tidak locate |
| `reboot` | `number` | 1 = reboot |
| `lastRequestedAt` | `number` | Timestamp request (untuk ACK matching) |
| `lastAckedAt` | `number` | Timestamp ACK dari Bridge |

**TrayWatcherBridgeCommandsPayload** — command level bridge di `/commands` path:

| Field | Tipe | Arti |
| --- | --- | --- |
| `resetHistoryPrefsRequestedAt` | `number` | Timestamp request reset cache |
| `resetHistoryPrefsAckedAt` | `number` | Timestamp ACK dari bridge |
| `bridgeRebootRequestedAt` | `number` | Timestamp request reboot bridge |
| `bridgeRebootAckedAt` | `number` | Timestamp ACK reboot dari bridge |

#### Subscribe Functions (Real-time)

Semua fungsi ini mengembalikan `Unsubscribe` function. Panggil di `useEffect`, cleanup saat komponen unmount.

| Fungsi | RTDB Path | Data dikembalikan |
| --- | --- | --- |
| `subscribeTrayWatcherGateways` | `/projects/UPATrayWatcher/gateways` | `TrayWatcherGatewayWithDevices[]` — semua gateway + device di masing-masing |
| `subscribeTrayWatcherGateway` | `.../gateways/{gatewayId}` | `TrayWatcherGatewayWithDevices` — satu gateway + semua device |
| `subscribeTrayWatcherNodes` | `.../gateways/{gatewayId}/devices` | `TrayWatcherNodeSnapshot[]` — semua node di satu gateway |
| `subscribeTrayWatcherNode` | `.../devices/{nodeId}` | `TrayWatcherNodeSnapshot` — satu node |
| `subscribeTrayWatcherControl` | `.../devices/{nodeId}/control` | `TrayWatcherControlPayload \| null` |
| `subscribeTrayWatcherBridgeCommands` | `.../gateways/{gatewayId}/commands` | `TrayWatcherBridgeCommandsPayload \| null` |

Semua data RTDB dinormalisasi sebelum dikembalikan ke komponen. Helper `normalizeNodeStatus`, `normalizeGatewayStatus`, `normalizeControlPayload`, `normalizeBridgeCommandsPayload` menangani perbedaan tipe (string vs number, null vs undefined) antara RTDB dan TypeScript.

#### Write Functions (Command)

Semua command dikirim ke RTDB `control` path. Setiap command menyertakan `lastRequestedAt` (timestamp) untuk matching dengan ACK dari Bridge. Bridge menulis `lastAckedAt` ke path yang sama setelah node meng-ACK.

| Fungsi | Payload | ACK flow |
| --- | --- | --- |
| `sendTrayWatcherConfig` | Config fields + `mute: null, locate: null, reboot: null` | Bridge → `lastAckedAt` di RTDB |
| `sendTrayWatcherReboot` | `reboot: 1` | Node reboot, tidak ada ACK |
| `sendTrayWatcherMute` | `mute: durationMs` | Bridge → `lastAckedAt` setelah node ACK |
| `sendTrayWatcherLocate` | `locate: 1` | Bridge → `lastAckedAt` setelah node ACK |
| `sendTrayWatcherResetBridgeHistoryPrefs` | `resetHistoryPrefsRequestedAt` ke `/commands` | Bridge → `resetHistoryPrefsAckedAt` |
| `sendTrayWatcherBridgeReboot` | `bridgeRebootRequestedAt` ke `/commands` | Bridge reboot, tidak ada ACK |

Semua write ke `control` memakai `sendWithRetry` (3 percobaan, jeda 1 detik). RTDB `update()` dipakai, bukan `set()`, agar field lain (seperti `lastAckedAt`) tidak terhapus.

#### CRUD Functions

| Fungsi | Path | Aksi |
| --- | --- | --- |
| `updateTrayWatcherInfo` | `.../devices/{nodeId}/info` | Simpan line dan lokasi node |
| `updateTrayWatcherGatewayInfo` | `.../gateways/{gatewayId}/info` | Simpan name dan lokasi gateway |
| `deleteTrayWatcherDevice` | `.../devices/{nodeId}` | Hapus node dari RTDB |
| `deleteTrayWatcherGateway` | `.../gateways/{gatewayId}` | Hapus gateway dari RTDB |

### history.ts (248 baris)

File ini menangani alarm history dan reset history di Firestore.

#### Interfaces

**TrayWatcherAlarmEvent** — 1 event alarm:

| Field | Tipe | Arti |
| --- | --- | --- |
| `id` | `string` | Document ID Firestore |
| `gatewayId` | `string \| undefined` | Bridge yang menulis event ini |
| `deviceId` | `string` | Node ID |
| `al` | `number` | Alarm level (1=S1, 2=S2, 3=ALL) |
| `s1t` | `number` | Durasi tray di S1 saat alarm (detik) |
| `s2t` | `number` | Durasi tray di S2 saat alarm (detik) |
| `t` | `number \| null` | Suhu saat alarm |
| `h` | `number \| null` | Kelembaban saat alarm |
| `wifiRSSI` | `number \| undefined` | WiFi signal bridge saat alarm |
| `uptimeSeconds` | `number \| undefined` | Uptime bridge saat alarm |
| `notes` | `string \| undefined` | Catatan manual user |
| `eventAt` | `Timestamp` | Waktu kejadian |

**TrayWatcherResetEvent** — 1 event reset:

| Field | Tipe | Arti |
| --- | --- | --- |
| `id` | `string` | Document ID Firestore |
| `gatewayId` | `string \| undefined` | Bridge yang menulis event ini |
| `deviceId` | `string` | Node ID |
| `rr` | `number` | Reset reason (ESP_RST_* enum) |
| `b` | `number` | Boot count setelah reset |
| `uptimeSeconds` | `number \| undefined` | Uptime bridge saat reset |
| `notes` | `string \| undefined` | Catatan manual user |
| `eventAt` | `Timestamp` | Waktu kejadian |

#### Alarm History Functions

| Fungsi | Query mode | Fungsi |
| --- | --- | --- |
| `subscribeTrayWatcherAlarmHistory` | Real-time (`onSnapshot`) | Subscribe ke semua alarm satu deviceId. Filter client-side berdasarkan date range. |
| `getTrayWatcherGatewayAlarmHistory` | One-shot (`getDocs`) | Ambil 50 alarm terbaru satu gatewayId. Query server-side. |
| `deleteAllTrayWatcherAlarmHistory` | One-shot | Hapus semua alarm satu deviceId. |
| `deleteTrayWatcherAlarmEvent` | One-shot | Hapus 1 event berdasarkan ID. |
| `updateTrayWatcherAlarmEvent` | One-shot | Update field `notes`. |

#### Reset History Functions

| Fungsi | Query mode | Fungsi |
| --- | --- | --- |
| `subscribeTrayWatcherResetHistory` | Real-time (`onSnapshot`) | Subscribe ke semua reset satu deviceId. |
| `getTrayWatcherGatewayResetHistory` | One-shot (`getDocs`) | Ambil 50 reset terbaru satu gatewayId. |
| `getResetHistoryPage` | One-shot, paginated | Cursor-based pagination. Mengembalikan `events` dan `lastDoc` untuk page berikutnya. |
| `getResetHistoryPageCount` | One-shot | Hitung total dokumen satu deviceId. |
| `deleteTrayWatcherResetEvent` | One-shot | Hapus 1 event berdasarkan ID. |
| `updateTrayWatcherResetEvent` | One-shot | Update field `notes`. |

**Catatan arsitektur:** Alarm di node detail memakai `onSnapshot` (real-time). Alarm di gateway detail memakai `getDocs` (one-shot). Reset di node detail memakai `onSnapshot`. Reset di gateway detail memakai `getDocs`. Crash log selalu pakai `getDocs` dengan paginasi.

### crash-log.ts (124 baris)

File ini menangani crash log di Firestore.

#### Interface

**TrayWatcherCrashLogEvent** — 1 event crash:

| Field | Tipe | Arti |
| --- | --- | --- |
| `id` | `string` | Document ID Firestore |
| `gatewayId` | `string \| undefined` | Bridge yang menulis event ini |
| `deviceId` | `string` | Node ID |
| `b` | `number \| undefined` | Boot count saat crash |
| `prevB` | `number \| undefined` | Boot count sebelum crash |
| `rr` | `number \| undefined` | Reset reason |
| `uptimeMs` | `number \| undefined` | Uptime node sebelum crash (ms) |
| `freeHeap` | `number \| undefined` | Free heap saat crash |
| `minFreeHeap` | `number \| undefined` | Minimum free heap tercatat |
| `core` | `number \| undefined` | Core yang crash (0 atau 1) |
| `programCounter` | `number \| undefined` | PC saat crash |
| `backtrace` | `string \| undefined` | Backtrace addresses (hex, spasi-delimited) |
| `backtraceCorrupt` | `boolean \| undefined` | Backtrace terpotong/corrupt |
| `backtraceContinues` | `boolean \| undefined` | Backtrace masih lanjut (terpotong buffer) |
| `reason` | `string \| undefined` | Alasan crash (dari panic handler) |
| `bridgeUptimeSeconds` | `number \| undefined` | Uptime bridge saat menerima crash context |
| `notes` | `string \| undefined` | Catatan manual user |
| `eventAt` | `Timestamp` | Waktu kejadian |

#### Functions

| Fungsi | Fungsi |
| --- | --- |
| `getCrashLogPage` | Cursor-based pagination. Mengembalikan `events` dan `lastDoc`. |
| `getCrashLogPageCount` | Hitung total crash log satu deviceId. |
| `getTrayWatcherGatewayCrashLog` | Ambil 50 crash log terbaru satu gatewayId. |
| `deleteTrayWatcherCrashLogEvent` | Hapus 1 event. |
| `updateTrayWatcherCrashLogEvent` | Update field `notes`. |

#### Helper Functions

| Fungsi | Fungsi |
| --- | --- |
| `formatCrashAddress` | Format angka ke hex address (`0x400d1234`). |
| `getCrashDecodeCommand` | Buat command `xtensa-esp32-elf-addr2line -pfiaC -e firmware.elf <addresses>` untuk decode backtrace offline. |

## RTDB Paths

Base path: `/projects/UPATrayWatcher/`

| Path | Penulis | Pembaca | Fungsi |
| --- | --- | --- | --- |
| `gateways/{bridgeDevId}/status` | Bridge | Web | Status bridge (online, uptime, RSSI, heap, IP, firmware, NTP, node count) |
| `gateways/{bridgeDevId}/info` | Web | Web | Metadata gateway (name, location) yang diisi user |
| `gateways/{bridgeDevId}/devices/{deviceId}/status` | Bridge | Web | Status node live (sensor, slot, alarm, mute, config) |
| `gateways/{bridgeDevId}/devices/{deviceId}/info` | Web | Web + Bridge | Metadata node (line, location) yang diisi user |
| `gateways/{bridgeDevId}/devices/{deviceId}/control` | Web + Bridge | Web + Bridge | Command dari web, ACK dari bridge |
| `gateways/{bridgeDevId}/commands` | Web + Bridge | Web + Bridge | Command level bridge (reset cache, reboot) |

### Control ACK Flow

```
Web menulis { mute: 300000, lastRequestedAt: 1234567890 } ke /control
  → Bridge membaca, mengirim "mute" ke node via mesh
    → Node meng-ACK ke bridge via mesh
      → Bridge menulis { lastAckedAt: 1234567890 } ke /control
        → Web melihat lastAckedAt == lastRequestedAt, command selesai
```

Bridge juga memulihkan `lastAckedAt` dari RTDB saat boot. Ini menangani skenario di mana bridge reboot setelah mengirim command tapi sebelum menulis ACK.

## Firestore Paths

Base path: `projects/{projectId}/` (projectId = `tray-watcher`)

| Collection | Penulis | Fungsi |
| --- | --- | --- |
| `alarmHistory/{eventId}` | Bridge | Event alarm: deviceId, alarm level, durasi slot, suhu, kelembaban, timestamp |
| `resetHistory/{eventId}` | Bridge | Event reset: deviceId, reset reason, boot count, timestamp |
| `crashLog/{eventId}` | Bridge | Event crash: deviceId, boot count, heap, core, PC, backtrace, reason, timestamp |

Bridge menulis `gatewayId` di setiap dokumen. Web menggunakan field ini untuk filter history per gateway di gateway detail page.

Node detail page memfilter client-side berdasarkan `deviceId` karena Firestore tidak mendukung compound query tanpa index.

## Routing

### Route Hierarchy

```text
/projects/[id]                              → TrayWatcherDashboard
/projects/[id]/[gatewayId]                  → TrayWatcherGatewayDetail
/projects/[id]/[gatewayId]/[nodeId]         → TrayWatcherNodeDetail
```

`[id]` adalah project ID dari Firestore (`tray-watcher`). `[gatewayId]` adalah `bridgeDevId` dari RTDB. `[nodeId]` adalah `deviceId` dari RTDB.

Setiap route page memanggil `getProjectById(id)` untuk verifikasi project ada dan mengambil metadata (name, description, iconName, accentColor). Jika project tidak ditemukan atau bukan `tray-watcher`, page mengembalikan 404.

### Data Flow per Page

**Dashboard** (`/projects/[id]`):
1. `subscribeTrayWatcherGateways()` — RTDB real-time listener
2. Render daftar gateway dengan `TrayWatcherProductionTable`
3. User klik gateway → navigasi ke `/projects/[id]/[gatewayId]`

**Gateway Detail** (`/projects/[id]/[gatewayId]`):
1. `subscribeTrayWatcherGateway(gatewayId)` — RTDB real-time listener
2. `getTrayWatcherGatewayAlarmHistory()` — Firestore one-shot
3. `getTrayWatcherGatewayResetHistory()` — Firestore one-shot
4. `subscribeTrayWatcherBridgeCommands(gatewayId)` — RTDB real-time listener
5. Render daftar node, settings bridge, bridge commands
6. User klik node → navigasi ke `/projects/[id]/[gatewayId]/[nodeId]`

**Node Detail** (`/projects/[id]/[gatewayId]/[nodeId]`):
1. `subscribeTrayWatcherNode(gatewayId, nodeId)` — RTDB real-time listener
2. Tab Sensor: render `TrayWatcherProductionTable` untuk 1 node
3. Tab Config:
   - `subscribeTrayWatcherControl(gatewayId, nodeId)` — RTDB real-time listener
   - `TrayWatcherConfigDialog` untuk edit config
   - `TrayWatcherSettingsTab` untuk lihat/ubah pengaturan
4. Tab History:
   - `subscribeTrayWatcherAlarmHistory()` — Firestore real-time listener
   - `subscribeTrayWatcherResetHistory()` — Firestore real-time listener
   - `TrayWatcherDetailSheet` untuk lihat detail event
5. Tab Crash Log:
   - `getCrashLogPage()` — Firestore paginated one-shot
   - `TrayWatcherDetailSheet` untuk lihat detail crash

## Normalisasi Data

RTDB menyimpan angka sebagai string, boolean sebagai `"true"`/`"1"`, dan field yang tidak ada sebagai `undefined`. Semua data dinormalisasi sebelum dikembalikan ke komponen.

| Helper | Fungsi |
| --- | --- |
| `toFiniteNumber(value, fallback)` | Konversi string/number ke number. Kembalikan fallback jika NaN/Infinity. |
| `toNullableFiniteNumber(value)` | Sama, tapi kembalikan `null` jika input null/undefined. |
| `toBoolean(value)` | `true`, `"true"`, `1`, `"1"` → `true`. Sisanya `false`. |
| `normalizeNodeStatus(raw, fallbackId)` | Normalisasi 25 field node status. |
| `normalizeGatewayStatus(raw)` | Normalisasi 12 field gateway status. |
| `normalizeControlPayload(raw)` | Normalisasi control payload. Kembalikan `null` jika `lastRequestedAt` <= 0. |
| `normalizeBridgeCommandsPayload(raw)` | Normalisasi bridge commands. |

## Hardware Version

Node V4 dan V5 mengirim field `hw` yang berbeda (`"v4"` atau `"v5"`). Web menggunakan field ini untuk:

- Menampilkan label hardware di node detail
- Menentukan apakah crash log tab relevan (hanya V5 yang mengirim crash context)
- Menampilkan field `fh`/`mfh` (hanya V5 yang mengirim free heap)

## Dependencies

Feature ini menggunakan:

- `firebase/database` — RTDB SDK (`onValue`, `ref`, `set`, `update`, `remove`)
- `firebase/firestore` — Firestore SDK (`onSnapshot`, `getDocs`, `deleteDoc`, `updateDoc`, `query`, `where`, `orderBy`, `limit`, `startAfter`, `getCountFromServer`)
- `@/lib/firebase/rtdb` — instance RTDB
- `@/lib/firebase/config` — instance Firestore (`db`)
- `@/lib/utils` — `cn()` untuk Tailwind class composition
- Shadcn UI components — `Button`, `Card`, `Dialog`, `Sheet`, `Select`, `Table`, `Tabs`, `Badge`, `Input`, `Label`, `Separator`, `DropdownMenu`, `Tooltip`, `Skeleton`, `sonner` (toast)
