# PLAN.md - Power Monitoring

> **Project:** OT-UPA-Insight  
> **Feature ID:** `power-monitoring`  
> **Site V1:** PT Ultra Prima Abadi, Pandaan  
> **Status:** Final planning baseline before implementation  
> **Planning date:** 11 September 2026  
> **Repository basis:** `iwandwip/OT-UPA-Insight` branch `main`, reviewed up to commit `6674652a9b35d2e337a760b9a0bc4ddefa6d7ac0`

---

## 1. Ringkasan

Power Monitoring adalah feature baru di dalam OT-UPA-Insight untuk membaca, menampilkan, menyimpan, menganalisis, dan mengekspor data kelistrikan dari Schneider PowerLogic PM5000 Series, terutama keluarga:

- PM51xx
- PM53xx
- PM55xx

V1 difokuskan untuk UPA Pandaan.

Secara fisik, asumsi awal V1 adalah:

```text
1 Device
├── 1 Waveshare ESP32-S3-ETH-8DI-8RO
└── 1 Schneider PowerLogic PM51xx / PM53xx / PM55xx
```

Di sisi web tidak ada konsep wajib seperti `MDP`, `SDP`, `Machine`, atau `Gateway`.

Web hanya mengenal **Device**.

Admin bebas memberi identitas bisnis pada device, misalnya:

- Power Meter Incoming
- SDP Packing
- Oven Line 22
- Utility Chiller
- Panel Produksi
- Mesin A

Dengan pendekatan ini, struktur aplikasi tidak terkunci pada topologi panel tertentu dan tetap dapat digunakan ketika jumlah maupun fungsi perangkat bertambah.

---

# 2. Keputusan Requirement yang Sudah Dikunci

## 2.1 Scope

| Item | Keputusan |
|---|---|
| Site | UPA Pandaan |
| Multi-site | Tidak untuk V1 |
| Jumlah device | Dinamis |
| Meter family | PM51xx, PM53xx, PM55xx |
| Exact model | Boleh belum diketahui |
| Control/write ke PM | Tidak ada |
| Mode | 100% monitoring/read-only |
| Waveshare | ESP32-S3-ETH-8DI-8RO |
| Hardware detail | Tidak menjadi fokus implementasi web awal |
| Firmware | Nantinya tetap di repo OT-UPA-Insight |
| Alarm | Belum V1 |
| Manual logging | Tetap berjalan sementara, kemudian bertahap digantikan |
| Device disable/archive | Tidak ada di V1 |
| Delete device | Ada, Admin-only |
| Auto discovery | Ya |
| Export | XLSX dan CSV |

---

## 2.2 Device Identity

Setiap Waveshare memiliki `deviceId` unik yang hardcoded di firmware.

Format yang direkomendasikan:

```text
UPA-PWR-001
UPA-PWR-002
UPA-PWR-003
...
```

`deviceId` bersifat:

- immutable
- tidak dapat diedit melalui web
- menjadi primary technical identity
- tidak mengandung lokasi
- tidak mengandung nama panel
- tidak mengandung nama mesin

Contoh:

```text
deviceId     : UPA-PWR-001
displayName  : Power Meter Incoming
location     : Panel Incoming Utility
meterFamily  : PM53XX
meterModel   : PM5330
```

Jika display name atau lokasi berubah, `deviceId` tetap sama.

---

## 2.3 Auto Discovery

Device **tidak dibuat manual dari web**.

Alur:

```text
Firmware UPA-PWR-001 mengirim telemetry
                ↓
RTDB mendeteksi key UPA-PWR-001
                ↓
Web menemukan deviceId
                ↓
Tidak ada metadata Firestore?
                ↓
Tampilkan sebagai:
UNCONFIGURED DEVICE
                ↓
Admin membuka device
                ↓
Admin mengisi nama/lokasi/meter
                ↓
Device menjadi configured
```

Artinya perangkat baru dapat muncul tanpa Admin harus melakukan "Add Device".

### Ketika device dihapus

Admin dapat melakukan `Delete Device`.

Delete melakukan:

1. hapus metadata/configuration Firestore
2. hapus historical data device
3. hapus latest telemetry node di RTDB

Jika perangkat fisik masih aktif:

```text
Delete Device
      ↓
RTDB node hilang
      ↓
Firmware kirim telemetry berikutnya
      ↓
RTDB node dibuat lagi
      ↓
Device muncul lagi sebagai Unconfigured
```

Ini adalah perilaku yang disengaja.

---

# 3. Prinsip Arsitektur

Feature mengikuti prinsip:

> **Read what the meter can provide, display useful live data, store only data that has historical value.**

Empat kelas data digunakan:

```text
LIVE
HISTORY
CONFIG
DERIVED
```

### LIVE

Data terbaru dari PM yang terus ditimpa.

Contoh:

- phase voltage
- phase current
- total kW
- kVAR
- kVA
- PF
- frequency
- cumulative kWh
- THD
- unbalance
- harmonics
- demand
- device timestamp

### HISTORY

Hanya parameter inti yang disimpan setiap 15 menit.

### CONFIG

Metadata yang diedit Admin.

### DERIVED

Nilai yang dihitung oleh web dari data PM tanpa menulis apa pun kembali ke meter.

Contoh:

- Energy Today
- Energy This Month
- Estimated Cost
- Online / Offline
- Last Seen
- consumption comparison antar device

---

# 4. Integrasi dengan Repo OT-UPA-Insight

Repo saat ini menggunakan:

- Next.js 16.1.3 App Router
- React 19.2.3
- TypeScript strict
- Tailwind CSS v4
- Shadcn UI
- Firebase 12.8
- Firestore
- Firebase Realtime Database
- Firebase Auth
- Recharts
- ExcelJS
- xlsx-js-style
- Sentry

Power Monitoring harus menggunakan stack yang sudah ada.

**Tidak perlu menambah framework atau state-management baru.**

---

# 5. Registrasi Project

Power Monitoring dibuat melalui mekanisme project registry yang sudah ada.

Metadata rekomendasi:

```text
Project ID    : power-monitoring
Project Name  : Power Monitoring
Description   : Real-time electrical monitoring and historical energy analysis for UPA Pandaan.
Icon          : Gauge
Category      : Monitoring
Accent Color  : Sky
Status        : Active
```

Project ID:

```text
power-monitoring
```

menjadi URL:

```text
/projects/power-monitoring
```

Catatan penting:

Create Project di halaman Admin hanya membuat metadata Firestore.

Feature tetap harus diregistrasikan di dispatcher:

```text
app/(dashboard)/projects/[id]/page.tsx
```

Jika dispatcher belum memiliki branch `power-monitoring`, project hanya menampilkan placeholder.

---

# 6. Feature Boundary

Feature baru dibuat terpisah dari:

```text
features/energy-monitoring
```

Jangan mengubah `energy-monitoring` lama menjadi Power Monitoring.

Alasannya:

- energy-monitoring existing berorientasi PZEM
- schema terlalu sederhana
- path RTDB legacy
- tidak mempunyai model device PM5000
- tidak mempunyai capability-based rendering
- tidak mempunyai auto discovery
- tidak mempunyai admin device configuration
- tidak mempunyai history model yang sesuai requirement baru

---

# 7. Struktur Folder yang Direkomendasikan

```text
features/
└── power-monitoring/
    ├── README.md
    ├── index.ts
    │
    ├── model/
    │   ├── types.ts
    │   ├── constants.ts
    │   └── schema.ts
    │
    ├── data/
    │   ├── realtime.ts
    │   ├── devices-firestore.ts
    │   ├── history-firestore.ts
    │   └── settings-firestore.ts
    │
    ├── lib/
    │   ├── device-status.ts
    │   ├── merge-devices.ts
    │   ├── energy-calculation.ts
    │   ├── cost-calculation.ts
    │   ├── reading-normalizer.ts
    │   ├── capability.ts
    │   ├── export-csv.ts
    │   └── export-xlsx.ts
    │
    ├── hooks/
    │   ├── use-power-devices.ts
    │   ├── use-device-history.ts
    │   └── use-power-settings.ts
    │
    └── ui/
        ├── dashboard.tsx
        ├── device-detail.tsx
        │
        └── components/
            ├── overview-kpi.tsx
            ├── device-card.tsx
            ├── device-grid.tsx
            ├── device-status-badge.tsx
            ├── unconfigured-device-card.tsx
            ├── device-config-dialog.tsx
            ├── delete-device-dialog.tsx
            ├── tariff-dialog.tsx
            ├── power-trend-chart.tsx
            ├── consumption-by-device-chart.tsx
            ├── history-filter.tsx
            ├── history-chart.tsx
            ├── history-table.tsx
            ├── electrical-tab.tsx
            ├── energy-tab.tsx
            ├── power-quality-tab.tsx
            └── device-info-tab.tsx
```

Feature barrel:

```ts
// features/power-monitoring/index.ts

export { PowerMonitoringDashboard } from "./ui/dashboard"
export { PowerMonitoringDeviceDetail } from "./ui/device-detail"
```

Data helper tetap diimport langsung dari `data/*`, mengikuti convention repo.

---

# 8. Routing

## 8.1 Dashboard utama

```text
/projects/power-monitoring
```

Dirender melalui dispatcher existing:

```text
app/(dashboard)/projects/[id]/page.tsx
```

Branch baru:

```tsx
if (project.id === "power-monitoring") {
  dashboard = (
    <PowerMonitoringDashboard
      projectId={project.id}
      projectName={project.name}
      projectDescription={project.description}
      iconName={project.iconName}
      accentColor={project.accentColor}
    />
  )
}
```

---

## 8.2 Device Detail

Jangan memakai nama route `gateway`.

Buat route yang eksplisit:

```text
/projects/power-monitoring/device/UPA-PWR-001
```

Implementasi:

```text
app/
└── (dashboard)/
    └── projects/
        └── [id]/
            └── device/
                └── [deviceId]/
                    ├── page.tsx
                    ├── loading.tsx
                    └── error.tsx
```

Static segment `device` membuat URL jelas dan menghindari penggunaan semantik `[gatewayId]` milik Tray Watcher.

Route harus:

1. `getProjectById(id)`
2. memastikan `project.id === "power-monitoring"`
3. menggunakan `ProjectAccessRoute`
4. meneruskan `allowedUserIds`
5. meneruskan metadata project
6. render `PowerMonitoringDeviceDetail`

Nested route **tidak boleh kehilangan access control** hanya karena keluar dari dispatcher utama.

---

# 9. Definisi Device

Dalam V1:

```text
Device = satu node monitoring power
```

Secara fisik:

```text
Device
├── Waveshare
└── PowerLogic meter
```

Web tidak perlu membuat object terpisah:

```text
Gateway
Meter
Panel
MDP
```

Semua konteks tersebut cukup sebagai metadata bebas.

---

# 10. Device Configuration Model

Firestore:

```text
projects/
└── power-monitoring/
    └── devices/
        └── UPA-PWR-001
```

Contoh:

```json
{
  "displayName": "Power Meter Incoming",
  "location": "Utility Room",
  "meterFamily": "PM53XX",
  "meterModel": "PM5330",
  "description": "Main incoming electrical meter",
  "createdAt": "...",
  "createdBy": "...",
  "updatedAt": "...",
  "updatedBy": "..."
}
```

Type:

```ts
export const METER_FAMILIES = [
  "UNKNOWN",
  "PM51XX",
  "PM53XX",
  "PM55XX",
] as const

export type MeterFamily = (typeof METER_FAMILIES)[number]

export interface PowerDeviceConfig {
  deviceId: string
  displayName: string
  location: string
  meterFamily: MeterFamily
  meterModel: string
  description: string
}
```

Default unconfigured:

```text
displayName = ""
location = ""
meterFamily = UNKNOWN
meterModel = ""
description = ""
```

`deviceId` tidak boleh editable.

---

# 11. Realtime Database

## 11.1 Tujuan RTDB

RTDB digunakan untuk:

- auto discovery
- latest telemetry
- live dashboard
- last seen
- device health
- capability discovery

RTDB **bukan historical database**.

---

## 11.2 Path

Gunakan project ID canonical:

```text
/projects/power-monitoring/devices/{deviceId}
```

Contoh:

```text
/projects/power-monitoring/devices/UPA-PWR-001
```

Recommended tree:

```text
projects
└── power-monitoring
    └── devices
        └── UPA-PWR-001
            ├── latest
            └── reported
```

---

## 11.3 `latest`

`latest` berisi current snapshot.

Setiap telemetry baru menggantikan data sebelumnya.

Contoh conceptual payload:

```json
{
  "timestamp": 1789099200000,
  "voltage": {
    "l1n": 229.8,
    "l2n": 230.4,
    "l3n": 229.1,
    "l1l2": 398.4,
    "l2l3": 399.1,
    "l3l1": 397.9,
    "avgLn": 229.77,
    "avgLl": 398.47
  },
  "current": {
    "l1": 125.2,
    "l2": 119.7,
    "l3": 123.1,
    "avg": 122.67,
    "neutral": 8.2
  },
  "power": {
    "kw": 78.4,
    "kvar": 21.2,
    "kva": 81.2
  },
  "energy": {
    "kwhDelivered": 128453.7,
    "kwhReceived": 0.0
  },
  "powerFactor": {
    "total": 0.96
  },
  "frequency": 50.02,
  "quality": {
    "voltageThd": 2.1,
    "currentThd": 8.4,
    "voltageUnbalance": 0.7,
    "currentUnbalance": 2.3
  }
}
```

Field optional digunakan untuk data yang tidak tersedia pada meter tertentu.

---

# 12. Capability-Based Rendering

Jangan membuat UI berbeda khusus PM51 / PM53 / PM55.

Gunakan satu normalized model.

Contoh:

```ts
interface PowerReading {
  timestamp: number

  voltage?: {
    l1n?: number
    l2n?: number
    l3n?: number
    l1l2?: number
    l2l3?: number
    l3l1?: number
    avgLn?: number
    avgLl?: number
  }

  current?: {
    l1?: number
    l2?: number
    l3?: number
    avg?: number
    neutral?: number
  }

  power?: {
    kw?: number
    kvar?: number
    kva?: number
  }

  energy?: {
    kwhDelivered?: number
    kwhReceived?: number
  }

  powerFactor?: {
    total?: number
  }

  frequency?: number

  quality?: {
    voltageThd?: number
    currentThd?: number
    voltageUnbalance?: number
    currentUnbalance?: number
    tdd?: number
  }

  demand?: {
    presentKw?: number
    predictedKw?: number
    peakKw?: number
  }

  harmonics?: Record<string, number>
}
```

Prinsip UI:

```text
field tersedia
    ↓
tampilkan

field tidak tersedia
    ↓
hide / N/A
```

Jangan memutuskan ketersediaan data hanya berdasarkan `meterModel` yang diketik Admin.

**Actual telemetry payload adalah sumber utama capability.**

Meter family/model berfungsi terutama sebagai metadata identifikasi.

---

# 13. PM5000 Register Compatibility

Schneider menyediakan register list terpisah untuk:

```text
PM51xx + PM53xx
```

dan:

```text
PM55xx + PM56xx + PM57xx
```

Karena itu web tidak boleh bergantung pada register address.

Normalisasi Modbus menjadi tanggung jawab firmware/data acquisition layer.

Contract-nya:

```text
PowerLogic registers
       ↓
Firmware driver
       ↓
Normalized telemetry
       ↓
Firebase
       ↓
Web
```

Web hanya membaca normalized payload.

Referensi Schneider:

- https://www.se.com/ie/en/faqs/FA234017/
- https://www.se.com/id/en/faqs/FA234023/

---

# 14. Realtime Refresh

Target V1:

```text
Telemetry / UI cadence: ±10 detik
```

Frontend menggunakan subscription RTDB.

Tidak perlu polling HTTP manual.

Jika RTDB mendapat perubahan, UI mengikuti update.

---

# 15. Online / Offline

Status tidak perlu disimpan sebagai field authoritative.

Status dihitung dari:

```text
now - latest.timestamp
```

Threshold V1:

```text
<= 60 detik = Online
> 60 detik  = Offline
```

Dengan telemetry nominal 10 detik, threshold 60 detik memberi toleransi sekitar enam missed updates.

Tampilkan:

```text
Online
Last seen 8 seconds ago
```

atau:

```text
Offline
Last seen 7 minutes ago
```

Tidak ada alarm offline pada V1.

Offline hanya merupakan **device status**.

---

# 16. Unconfigured Device

Device dianggap configured jika mempunyai Firestore config yang valid.

Contoh unconfigured:

```text
UPA-PWR-004
Unconfigured Device
Online
Last Seen: 4s ago

[Configure]
```

Admin dapat klik Configure.

User non-admin hanya melihat badge `Unconfigured`.

---

# 17. History

## 17.1 Interval

Historical snapshot:

```text
15 menit
```

Idealnya writer berjalan pada boundary:

```text
00
15
30
45
```

Contoh:

```text
10:00
10:15
10:30
10:45
11:00
```

Timestamp harus sinkron dengan waktu yang reliable.

---

## 17.2 History Data

History **tidak menyimpan seluruh telemetry**.

V1 menyimpan parameter utama:

```ts
interface PowerHistoryReading {
  timestamp: Timestamp

  energyKwhDelivered: number

  activePowerKw: number

  voltageAvg: number
  currentAvg: number

  powerFactor: number
  frequencyHz: number

  voltageThd?: number
  currentThd?: number

  voltageUnbalance?: number
  currentUnbalance?: number
}
```

Field power quality bersifat optional.

Data berikut **tidak perlu disimpan 15 menit sekali**:

- individual harmonics
- semua min/max internal meter
- timer
- semua per-phase kW/kVA/kVAR
- seluruh raw register
- metadata device berulang
- detailed alarms karena alarm belum V1

Data detail tetap dapat ditampilkan melalui latest telemetry.

---

# 18. Firestore History Structure

Recommended:

```text
projects/
└── power-monitoring/
    └── devices/
        └── UPA-PWR-001/
            └── history/
                ├── 20260911-1000
                ├── 20260911-1015
                ├── 20260911-1030
                └── ...
```

Gunakan interval key deterministic:

```text
YYYYMMDD-HHmm
```

Contoh:

```text
20260911-1015
```

Keuntungan:

- mudah didiagnosis
- idempotent
- snapshot interval yang sama tidak membuat duplicate document
- delete bulanan tetap dapat menggunakan timestamp query
- write rate sangat rendah sehingga sequential key tidak menimbulkan isu praktis di skala ini

---

# 19. History Volume

Dengan interval 15 menit:

```text
4 record/jam
96 record/hari/device
±2.880 record/bulan/device
```

Jika terdapat 10 device:

```text
±28.800 history documents/bulan
```

Karena raw month dapat diekspor lalu dihapus Admin, storage dapat dikontrol.

Realtime 10 detik **tidak menambah histori**, karena latest RTDB selalu overwrite.

---

# 20. Ownership Penulisan History

Browser/dashboard **tidak boleh menjadi pihak yang menentukan apakah history disimpan**.

Jangan membuat mekanisme:

```text
dashboard sedang dibuka
        ↓
baru history disimpan
```

karena history akan hilang saat tidak ada user membuka web.

Contract arsitektur:

```text
Device / ingestion layer
        │
        ├── 10s → RTDB latest
        │
        └── 15m → Firestore history
```

Implementasi writer 15 menit ditentukan pada fase firmware/integration.

Web hanya:

- subscribe latest
- read/query history
- export history
- delete history Admin-only

---

# 21. Energy Calculation

PM memberikan cumulative energy counter.

Contoh:

```text
00:00  125000.0 kWh
24:00  126240.0 kWh
```

Consumption:

```text
126240.0 - 125000.0
= 1240.0 kWh
```

Dengan cara ini tidak ada proses write/control ke PowerLogic.

---

## 21.1 Energy Today

```text
latest cumulative kWh
-
baseline kWh awal hari
```

---

## 21.2 Energy This Month

```text
latest cumulative kWh
-
baseline kWh awal bulan
```

---

## 21.3 Counter Reset Handling

Jangan menggunakan satu subtraction buta.

Implementasikan helper yang:

1. sort history ascending
2. hitung delta antar titik
3. hanya jumlahkan positive delta
4. ketika counter turun drastis, anggap counter reset/rollover
5. lanjutkan akumulasi dari segmen baru

Pseudo:

```ts
if (current >= previous) {
  consumption += current - previous
} else {
  // meter reset / rollover
  consumption += Math.max(current, 0)
}
```

UI dapat memberi indikator `estimated` jika terdapat gap data besar.

---

# 22. Electricity Cost

Biaya adalah nilai turunan.

PM tidak perlu mengetahui tarif.

Formula dasar:

```text
Estimated Cost
=
Energy Consumption
×
Tariff Rp/kWh
```

Global setting:

```text
projects/power-monitoring/settings/general
```

Contoh:

```json
{
  "tariffRpPerKwh": 0,
  "updatedAt": "...",
  "updatedBy": "..."
}
```

Nilai awal implementasi harus diisi dari tarif listrik aktual pabrik.

Jangan menanam tarif bisnis yang belum diverifikasi ke dalam source code.

Gunakan constant hanya sebagai fallback UI:

```ts
DEFAULT_TARIFF_RP_PER_KWH
```

Setelah setting Firestore tersedia, nilai Firestore menjadi authoritative.

Admin dapat mengubah tarif.

User biasa read-only.

V1 belum menangani:

- WBP/LWBP
- denda kVARh
- time-of-use
- demand charge
- pajak
- tarif bertingkat

Label UI harus:

```text
Estimated Cost
```

bukan:

```text
Actual Electricity Bill
```

---

# 23. Dashboard Overview

Target desain:

> simple but powerful

Jangan membuat wall-of-numbers.

## 23.1 KPI

Enam KPI utama:

```text
1. Total Power Now
2. Energy Today
3. Energy This Month
4. Estimated Cost This Month
5. Average Power Factor
6. Online Devices / Total
```

Contoh:

```text
┌─────────────────────┐
│ Total Power Now     │
│ 523.4 kW            │
└─────────────────────┘

┌─────────────────────┐
│ Energy Today        │
│ 7,821 kWh           │
└─────────────────────┘

┌─────────────────────┐
│ This Month          │
│ 184.2 MWh           │
└─────────────────────┘

┌─────────────────────┐
│ Est. Cost           │
│ Rp xxx.xxx.xxx      │
└─────────────────────┘

┌─────────────────────┐
│ Avg PF              │
│ 0.96                │
└─────────────────────┘

┌─────────────────────┐
│ Devices             │
│ 8 / 9 Online        │
└─────────────────────┘
```

---

# 24. Dashboard Charts

Batasi dashboard utama pada chart yang benar-benar berguna.

## 24.1 Power Trend

Default:

```text
Total kW
```

Window awal:

```text
Today
```

Data berasal dari history 15 menit.

---

## 24.2 Consumption by Device

Gunakan bar chart.

Contoh:

```text
Power Meter Incoming     █████████████  36%
SDP Packing              ████████       23%
Oven Line 22             ██████         18%
Utility                   █████          14%
Others                    ███             9%
```

Nama menggunakan `displayName`.

Jika device unconfigured:

```text
UPA-PWR-004
```

digunakan sebagai fallback.

---

# 25. Device Cards

Tidak gunakan istilah MDP.

Card:

```text
Power Meter Incoming
PM5330

78.4 kW
PF 0.96
Today 1,240 kWh

Online
Last Seen 8s ago
```

Jika belum configured:

```text
UPA-PWR-004
Unconfigured Device

83.1 kW
PF 0.95

Online

[Configure]  // Admin only
```

Klik card membuka:

```text
/projects/power-monitoring/device/{deviceId}
```

---

# 26. Device Detail

Tabs V1:

```text
Overview
Electrical
Energy
Power Quality
Device
```

Hindari terlalu banyak tabs pada awal implementasi.

---

## 26.1 Overview

Tampilkan:

- Active Power
- Voltage Avg
- Current Avg
- PF
- Frequency
- Energy cumulative
- Energy Today
- Energy This Month
- Online/Offline
- Last Seen

---

## 26.2 Electrical

Tampilkan jika tersedia:

### Voltage

- L1-N
- L2-N
- L3-N
- L1-L2
- L2-L3
- L3-L1
- average

### Current

- L1
- L2
- L3
- average
- neutral jika tersedia

### Power

- kW
- kVAR
- kVA
- per-phase jika telemetry menyediakan

### PF

- total
- phase detail jika tersedia

### Frequency

- Hz

---

## 26.3 Energy

Tampilkan:

- cumulative delivered kWh
- cumulative received kWh jika ada
- today consumption
- month consumption
- estimated month cost
- trend

---

## 26.4 Power Quality

Tampilkan **hanya jika tersedia**:

- voltage THD
- current THD
- voltage unbalance
- current unbalance
- TDD
- harmonics
- K-factor
- crest factor

Harmonics dibuat collapsible/detail view.

Jangan menyimpan seluruh harmonics ke history.

PM51xx / PM53xx / PM55xx dapat mempunyai capability berbeda.

UI tetap satu.

---

## 26.5 Device

Tampilkan:

```text
Device ID
Display Name
Location
Meter Family
Meter Model
Description
Status
Last Seen
Reported Firmware
Reported Protocol Version
```

Admin mendapat:

```text
Edit
Delete
```

User biasa read-only.

---

# 27. History Page / Section

History dapat menjadi tab utama dashboard:

```text
Overview
History
```

Device detail memiliki history context sendiri melalui chart Energy/Electrical.

Dashboard History menyediakan filter:

```text
Device
Date Range
Metric
```

Preset:

```text
Today
7 Days
30 Days
This Month
Custom
```

Metric selector:

```text
Active Power
Energy
Voltage
Current
Power Factor
Frequency
Voltage THD
Current THD
Voltage Unbalance
Current Unbalance
```

Jangan menampilkan banyak metric dengan unit berbeda dalam satu Y-axis secara default.

Default:

```text
Active Power (kW)
```

---

# 28. History Table

Columns mengikuti metric utama.

Contoh:

```text
Timestamp
Device
kW
kWh
Voltage Avg
Current Avg
PF
Hz
THD V
THD I
V Unbalance
I Unbalance
```

Gunakan pagination/virtualization hanya jika memang perlu.

Jangan fetch semua history sepanjang masa saat halaman dibuka.

Query harus selalu range-bounded.

---

# 29. Export CSV

CSV menggunakan browser API, tidak membutuhkan dependency baru.

Field:

```text
timestamp
deviceId
displayName
location
meterFamily
meterModel
activePowerKw
energyKwhDelivered
voltageAvg
currentAvg
powerFactor
frequencyHz
voltageThd
currentThd
voltageUnbalance
currentUnbalance
```

Filename:

```text
power-monitoring_2026-09.csv
```

Jika satu device:

```text
UPA-PWR-001_2026-09.csv
```

---

# 30. Export XLSX

Repo sudah memiliki:

```text
exceljs
xlsx-js-style
```

Gunakan **ExcelJS** sebagai default supaya tidak menambah dependency.

Workbook monthly export:

```text
Power Monitoring - 2026-09.xlsx

Sheet:
1. Summary
2. History
3. Devices
```

### Summary

- period
- total devices
- total energy from available data
- estimated cost
- tariff used
- export timestamp

### History

Raw 15-minute data.

### Devices

Metadata setiap device pada saat export.

Jangan menaruh raw harmonics di export V1.

---

# 31. Delete History by Month

Admin-only.

Flow:

```text
History
   ↓
Select Month
   ↓
Export XLSX / CSV
   ↓
Delete Month
   ↓
Confirmation
```

Strong confirmation:

```text
Delete all Power Monitoring history for September 2026?

Type:
DELETE 2026-09
```

Current month **tidak boleh dihapus melalui normal UI** karena dashboard membutuhkan baseline untuk Energy This Month.

Delete month hanya untuk completed month.

Tidak perlu menyimpan monthly summary permanen setelah deletion.

Backup offline menjadi tanggung jawab export.

---

# 32. Admin Configuration

Tidak perlu halaman Admin baru di `/admin`.

Device configuration dapat hidup di Power Monitoring feature.

Admin-only controls:

- Configure Unconfigured Device
- Edit Device
- Delete Device
- Update Electricity Tariff
- Delete Historical Month

User biasa:

- melihat data
- melihat history
- export data jika diputuskan tersedia untuk semua user

Rekomendasi V1:

```text
Export = semua user project yang punya akses
Delete/config = Admin only
```

---

# 33. Admin Device Configuration Dialog

Fields:

```text
Device ID
  readonly

Display Name
  required

Location
  optional

Meter Family
  UNKNOWN
  PM51XX
  PM53XX
  PM55XX

Meter Model
  optional free text

Description
  optional
```

Contoh exact model:

```text
PM5110
PM5330
PM5340
PM5560
PM5563
```

Jangan hardcode exact model sebagai closed list pada V1 karena kondisi lapangan belum diinventaris penuh.

---

# 34. Device Merge Logic

Dashboard perlu menggabungkan dua sumber:

```text
RTDB
deviceId + latest telemetry

Firestore
deviceId + human metadata
```

Pseudo:

```ts
for each realtimeDevice:
  config = configs[deviceId] ?? null

  return {
    deviceId,
    configured: config !== null,
    config,
    latest: realtimeDevice.latest,
    online: deriveOnline(latest.timestamp)
  }
```

Selain itu, Firestore-configured device yang tidak ada lagi di RTDB tetap ditampilkan sebagai:

```text
Offline
```

supaya hilangnya hardware tidak menyebabkan device tiba-tiba lenyap dari dashboard.

Jadi union:

```text
RTDB device IDs
UNION
Firestore config IDs
```

---

# 35. Device Deletion Logic

Admin Delete Device:

```text
1. Verify admin
2. Confirm exact deviceId
3. Delete Firestore device history in chunks
4. Delete Firestore device config
5. Remove RTDB device node
6. Refresh view
```

Jika hardware masih online:

```text
next 10-second telemetry
        ↓
RTDB node recreated
        ↓
Unconfigured Device
```

---

# 36. Firestore Settings

Path:

```text
projects/power-monitoring/settings/general
```

Type:

```ts
interface PowerMonitoringSettings {
  tariffRpPerKwh: number
  updatedAt: Timestamp
  updatedBy: string
}
```

V1 cukup satu global tariff.

---

# 37. No Alarm Engine in V1

Jangan implementasikan:

- alarm rules
- threshold editor
- notifications
- alarm history
- acknowledgment
- escalation
- email
- WhatsApp

Tetapi schema realtime jangan menghalangi penambahan alarm pada future phase.

Potential future:

```text
projects/power-monitoring/alerts
```

Tidak dibuat sekarang.

---

# 38. No Control in V1

Tidak boleh ada:

```text
Start / Stop
Reset
Change setpoint
Reset demand
Reset energy
Write Modbus
Change meter configuration
```

Web adalah read-only terhadap physical power meter.

Satu-satunya write dari web:

```text
human metadata
settings
history deletion
RTDB cleanup saat Delete Device
```

---

# 39. UI Style

Ikuti visual language OT-UPA-Insight.

Gunakan:

- `ProjectDashboardHeader`
- existing Shadcn components
- existing Card/Tabs/Badge/Dialog
- `getAccentClasses(accentColor)`
- `getIconComponent(iconName)`
- `cn()`
- Sonner toast
- Recharts

Jangan membuat design system baru.

Target:

```text
clean
industrial
compact
readable
responsive
```

Bukan dashboard yang penuh gauge dekoratif.

Gunakan angka dan chart hanya jika membantu keputusan.

---

# 40. Responsive Design

Desktop:

```text
6 KPI → 3 x 2 atau 6-column sesuai space
Charts → 2-column
Device Cards → responsive grid
```

Tablet:

```text
2-3 KPI per row
chart stack bila perlu
```

Mobile:

```text
1-2 KPI per row
device card full width
history table horizontal scroll / compact
```

---

# 41. Empty States

## No Device

```text
No Power Monitoring devices detected yet.

Waiting for a device to publish telemetry.
```

## Unconfigured

```text
Device detected
UPA-PWR-001

This device has not been configured yet.
```

## No History

```text
No historical data is available for the selected period.
```

## Offline

Jangan tampil sebagai fatal error.

```text
Offline
Last data received 2 hours ago.
```

Data terakhir tetap dapat ditampilkan dengan visual stale state.

---

# 42. Error Handling

Pisahkan:

### Firebase permission

```text
Unable to access Power Monitoring data.
```

### No telemetry

```text
No telemetry received yet.
```

### Data malformed

Skip invalid field, jangan crash seluruh dashboard.

### History query error

History section menampilkan error lokal, overview tetap berjalan.

Feature failure jangan membuat seluruh OT-UPA-Insight mati.

---

# 43. Data Validation

Telemetry berasal dari hardware, tetapi tetap treat sebagai untrusted data.

Normalizer harus:

- cek finite number
- reject NaN
- reject Infinity
- optional clamp hanya untuk impossible technical values jika rule jelas
- tolerate missing field
- tolerate unknown extra field
- tolerate old payload version

Tambahkan:

```text
schemaVersion
```

pada reported payload saat firmware phase dimulai.

---

# 44. Suggested RTDB Reported Metadata

Future firmware contract:

```json
{
  "reported": {
    "deviceId": "UPA-PWR-001",
    "firmwareVersion": "1.0.0",
    "schemaVersion": 1,
    "meterFamily": "PM53XX",
    "meterModel": "PM5330"
  }
}
```

`reported` bukan pengganti admin metadata.

Bedakan:

```text
reported meter model
```

vs:

```text
admin configured meter model
```

Jika berbeda, nanti UI dapat memberi warning.

Tidak wajib V1 web pertama.

---

# 45. Security

## Current Repo Condition

Saat planning dibuat:

- sebagian besar non-APAR Firestore path masih terbuka untuk development
- RTDB root masih `.read: true` dan `.write: true`

Ini **release blocker** untuk production Power Monitoring.

Jangan menganggap existing rules aman untuk telemetry industri.

---

## 45.1 Target Firestore Rules

Conceptual:

```text
projects/power-monitoring
├── read project users
│
├── devices
│   ├── read project users
│   └── write admin only
│
├── devices/{deviceId}/history
│   ├── read project users
│   ├── create ingestion/device layer
│   └── delete admin only
│
└── settings
    ├── read project users
    └── write admin only
```

Karena repo saat ini menggunakan client SDK only, auth strategy untuk hardware writer harus diputuskan ketika firmware/integration dimulai.

---

## 45.2 Target RTDB Rules

Web:

```text
authenticated users → read
admin → cleanup/delete
```

Hardware:

```text
write own device path only
```

Ideal future concept:

```text
device UPA-PWR-001
can write only
/projects/power-monitoring/devices/UPA-PWR-001
```

Exact device authentication dibahas di firmware phase.

**Jangan deploy restrictive rules sebelum firmware authentication siap.**

---

# 46. Project Access

Power Monitoring mengikuti access system yang sudah ada:

```text
projects/{projectId}.allowedUserIds
```

Main dashboard sudah melalui:

```text
ProjectAccessRoute
```

Device detail route harus menerapkan guard yang sama.

Tidak dibuat role PowerMonitoringUser baru pada V1.

Admin permission tetap menggunakan role existing:

```text
userProfile.role === "admin"
```

---

# 47. Firestore Query Strategy

Jangan query seluruh history.

Contoh:

```text
deviceId = UPA-PWR-001
from = 2026-09-01 00:00
to   = 2026-10-01 00:00
```

Query:

```text
history where timestamp >= from
        where timestamp < to
        orderBy timestamp
```

Default history view tidak lebih dari range yang diminta.

Gunakan Firestore index hanya jika query benar-benar membutuhkannya.

Jangan menambah composite index spekulatif.

---

# 48. Data Fetch Strategy

## Overview

Subscribe:

```text
RTDB all device latest
Firestore device configs
Firestore global settings
```

History hanya diambil untuk kebutuhan KPI/trend.

---

## Device Detail

Subscribe:

```text
RTDB selected device
Firestore selected config
```

Fetch history sesuai range aktif.

---

## History

Query Firestore hanya setelah user memilih:

```text
range
device
metric
```

---

# 49. Performance

Hindari:

- subscription history seluruh bulan secara realtime jika tidak perlu
- duplicate listeners per card
- satu listener untuk setiap metric
- reading seluruh RTDB root
- menyimpan full harmonics ke Firestore
- chart rerender karena object mapping tidak stabil

Prefer:

```text
1 RTDB subscription → device latest collection
1 Firestore subscription → configs
range query → history on demand
```

---

# 50. Existing Dependencies to Reuse

Tidak perlu dependency baru untuk feature V1.

| Need | Existing |
|---|---|
| UI | Shadcn |
| Icons | Lucide |
| Charts | Recharts |
| Firebase | firebase |
| XLSX | exceljs |
| CSV | Browser Blob |
| Date | date-fns |
| Validation | zod |
| Toast | sonner |

---

# 51. Recommended Development Sequence

## Phase 0 - Repository Preparation

Read:

```text
AGENTS.md
features/AGENTS.md
app/AGENTS.md
firebase/AGENTS.md
```

Verify latest branch.

Run baseline:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Record any pre-existing failures before changing code.

---

## Phase 1 - Register Project

Create through Admin:

```text
power-monitoring
```

Then:

- add export in `components/dashboard/index.ts`
- add dispatcher branch
- create skeleton `features/power-monitoring`
- update `features/README.md`
- update applicable route docs

Acceptance:

```text
/projects/power-monitoring
```

renders PowerMonitoringDashboard rather than DashboardPlaceholder.

---

## Phase 2 - Types and Data Contracts

Implement:

```text
model/types.ts
model/constants.ts
model/schema.ts
```

Define:

- meter family
- device config
- latest reading
- history reading
- settings
- merged device view model

Add runtime parsing/normalization for RTDB payload.

Acceptance:

malformed optional telemetry cannot crash dashboard.

---

## Phase 3 - RTDB Realtime Layer

Implement:

```text
data/realtime.ts
```

Functions:

```text
subscribePowerDevices()
subscribePowerDevice(deviceId)
removePowerDeviceRealtimeNode()
```

Path:

```text
/projects/power-monitoring/devices
```

Acceptance:

fake RTDB node appears automatically as Unconfigured Device.

---

## Phase 4 - Firestore Device Config

Implement:

```text
data/devices-firestore.ts
```

Functions:

```text
subscribePowerDeviceConfigs()
getPowerDeviceConfig()
upsertPowerDeviceConfig()
deletePowerDeviceConfig()
```

Admin edit dialog.

Acceptance:

Admin can name an unconfigured device.

Refresh retains name.

User cannot see edit/delete control.

---

## Phase 5 - Device Merge + Status

Implement:

```text
lib/merge-devices.ts
lib/device-status.ts
hooks/use-power-devices.ts
```

Merge:

```text
RTDB IDs ∪ Firestore IDs
```

Online threshold:

```text
60 seconds
```

Acceptance:

configured device remains visible Offline even when realtime data is absent.

---

## Phase 6 - Overview UI

Implement:

- header
- KPI cards
- device cards
- online/offline
- last seen
- simple loading state
- responsive layout

Initial KPI may use available data first.

History-dependent KPI can show:

```text
Insufficient history
```

until history exists.

---

## Phase 7 - Device Detail Route

Implement:

```text
/projects/[id]/device/[deviceId]
```

Add:

- page.tsx
- loading.tsx
- error.tsx
- ProjectAccessRoute
- PowerMonitoringDeviceDetail

Tabs:

```text
Overview
Electrical
Energy
Power Quality
Device
```

Acceptance:

direct URL/bookmark works.

Unauthorized project user remains blocked.

---

## Phase 8 - Firestore History

Implement:

```text
data/history-firestore.ts
hooks/use-device-history.ts
```

Required read/query/delete APIs.

Do not make browser responsible for automatic 15-minute persistence.

For development, history can be tested using controlled fixture/seed data.

Acceptance:

range query displays ordered 15-minute readings.

---

## Phase 9 - Energy and Cost

Implement:

```text
lib/energy-calculation.ts
lib/cost-calculation.ts
data/settings-firestore.ts
```

Support:

- today kWh
- current month kWh
- estimated current month cost
- tariff settings

Acceptance:

calculation handles normal cumulative counter and reset.

---

## Phase 10 - History UI

Implement:

- range presets
- custom date
- device selector
- metric selector
- Recharts trend
- history table

Acceptance:

changing range does not fetch unrelated history.

---

## Phase 11 - Export

Implement:

```text
lib/export-xlsx.ts
lib/export-csv.ts
```

Use:

```text
ExcelJS
```

No new package.

Acceptance:

Excel opens normally.

CSV opens normally.

Timestamp and numeric values remain parseable.

---

## Phase 12 - Monthly Cleanup

Admin-only:

```text
Select completed month
Export
Delete Month
```

Require typed confirmation.

Delete history in chunks to avoid huge batch.

Acceptance:

month disappears after deletion.

Current month cannot be deleted from normal UI.

---

## Phase 13 - Delete Device

Admin-only.

Delete:

```text
history
config
RTDB node
```

Acceptance test:

### Device offline

```text
Delete
→ device disappears
```

### Device still transmitting

```text
Delete
→ disappears
→ next telemetry arrives
→ UPA-PWR-xxx appears again
→ Unconfigured
```

---

## Phase 14 - Security Hardening

Before production rollout:

- define Firestore rules Power Monitoring
- define RTDB read rules
- define device writer auth strategy
- Admin-only configuration/delete
- verify ProjectAccessRoute
- dry-run Firebase deploy

Do not execute Firebase deployment without explicit approval.

---

## Phase 15 - Firmware Integration

Only after web contract stable.

Firmware scope later:

```text
deviceId
Modbus polling
PM51/53/55 profiles
normalizer
10-second latest telemetry
15-minute history writer
network reconnect
NTP
watchdog
Firebase authentication
schemaVersion
```

This PLAN intentionally does not detail Arduino implementation yet.

---

# 52. Firmware Folder Target

When firmware phase starts:

```text
firmware/
└── UPAPowerMonitoring/
    └── UPAPowerMonitoringV1/
        └── UPAPowerMonitoringV1.ino
```

Read first:

```text
firmware/AGENTS.md
firmware/arduino-rules.md
```

Do not import firmware into Next.js.

---

# 53. PM Family Driver Boundary

Future firmware:

```text
MeterReader
├── PM51xxProfile
├── PM53xxProfile
└── PM55xxProfile
```

or exact-model profile where necessary.

Web receives the same normalized contract regardless of meter.

Do not expose Modbus register address into UI or Firestore history schema.

---

# 54. Testing Strategy

Repo tidak mempunyai satu unified JavaScript test runner script, tetapi Node tests dapat dijalankan dengan `tsx --test`.

Recommended tests:

## Unit

```text
energy-calculation.test.ts
device-status.test.ts
merge-devices.test.ts
reading-normalizer.test.ts
export-csv.test.ts
```

Test cases:

### Energy

- monotonic cumulative
- counter reset
- missing reading
- duplicate timestamp
- empty history

### Device status

- fresh 10s
- 59s
- 61s
- no timestamp

### Merge

- RTDB only → Unconfigured
- Firestore only → Offline configured
- both → Configured live
- deleted config + realtime → Unconfigured

### Normalizer

- missing optional field
- NaN
- null
- extra unknown field
- old schema

---

# 55. Manual QA

## Project

- project visible in project list
- access restriction works
- archived behavior unchanged

## Overview

- desktop
- tablet
- mobile
- zero devices
- mixed online/offline
- unconfigured device

## Device

- direct URL
- refresh
- browser back
- missing device ID
- offline device

## Admin

- configure
- edit
- tariff
- delete
- monthly history delete

## History

- Today
- 7 Days
- 30 Days
- This Month
- Custom

## Export

- CSV
- XLSX
- empty data
- single device
- multiple device
- Indonesian display formatting does not corrupt raw numeric export

---

# 56. Required Verification After Implementation

Run:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Then manual QA:

```bash
pnpm dev
```

Firebase JSON validation if rules changed:

```bash
node -e "JSON.parse(require('fs').readFileSync('firebase/database.rules.json','utf8'))"
node -e "JSON.parse(require('fs').readFileSync('firebase/firestore.indexes.json','utf8'))"
```

Before actual rules deploy:

```bash
pnpm deploy:firebase:dry
```

Actual deploy requires explicit approval.

---

# 57. Definition of Done V1

Power Monitoring V1 dianggap selesai jika:

- [ ] project `power-monitoring` terdaftar
- [ ] feature baru terpisah dari energy-monitoring
- [ ] `/projects/power-monitoring` berfungsi
- [ ] device muncul otomatis dari RTDB
- [ ] unknown device tampil Unconfigured
- [ ] Admin dapat configure device
- [ ] deviceId immutable
- [ ] device name tidak mengandung konsep wajib MDP
- [ ] jumlah device dinamis
- [ ] latest telemetry update ±10 detik
- [ ] Online/Offline dari last seen
- [ ] overview memiliki 6 KPI utama
- [ ] device cards simple dan readable
- [ ] device detail route dapat dibookmark
- [ ] electrical data tampil sesuai field tersedia
- [ ] power quality hanya tampil jika tersedia
- [ ] history query 15-minute data berfungsi
- [ ] history tidak menyimpan full telemetry
- [ ] Energy Today dihitung dari cumulative meter data
- [ ] Energy This Month dihitung dari cumulative meter data
- [ ] tariff dapat diubah Admin
- [ ] Estimated Cost tampil
- [ ] trend history berfungsi
- [ ] comparison consumption antar device berfungsi
- [ ] export CSV berfungsi
- [ ] export XLSX berfungsi
- [ ] Admin dapat delete completed-month history
- [ ] tidak ada monthly summary permanen
- [ ] Admin dapat delete device
- [ ] device aktif muncul lagi sebagai Unconfigured setelah delete
- [ ] tidak ada alarm engine
- [ ] tidak ada PM control/write
- [ ] existing projects tidak rusak
- [ ] lint lolos
- [ ] TypeScript lolos
- [ ] production build lolos

---

# 58. Explicitly Out of Scope V1

Jangan scope-creep ke:

- multi-site
- alarm engine
- WhatsApp notification
- email notification
- acknowledgement workflow
- threshold configuration
- PM register write
- remote switching
- breaker control
- demand control
- automated power optimization
- WBP/LWBP billing
- actual PLN bill reconciliation
- retained monthly summary setelah raw delete
- daily manual-form clone
- device disable/archive
- MDP master
- SDP master
- machine master
- hierarchy builder
- topology editor
- user-created device
- firmware OTA
- device provisioning UI
- Modbus setup UI

Semua dapat menjadi future phase bila benar-benar diperlukan.

---

# 59. Future Extensions

Arsitektur V1 sengaja memungkinkan:

```text
Alarm Engine
Device Auth
Multi-site
Tariff schedules
Demand analytics
Energy intensity
Production vs kWh
OEE vs energy
Power quality score
Predictive anomaly detection
Monthly summaries
Long-term aggregates
Device firmware health
```

tanpa mengubah identity model dasar.

---

# 60. Architecture Diagram

```text
┌─────────────────────────────────────────────┐
│ Schneider PowerLogic PM51 / PM53 / PM55   │
└──────────────────────┬──────────────────────┘
                       │
                     Modbus
                       │
                       ▼
┌─────────────────────────────────────────────┐
│ Waveshare ESP32-S3                         │
│ deviceId: UPA-PWR-001                      │
└──────────────────────┬──────────────────────┘
                       │
                normalized telemetry
                       │
          ┌────────────┴─────────────┐
          │                          │
          ▼                          ▼
┌─────────────────┐        ┌──────────────────┐
│ Firebase RTDB   │        │ Cloud Firestore │
│                 │        │                  │
│ latest          │        │ device config    │
│ reported        │        │ settings         │
│ ~10 sec         │        │ 15m history      │
└────────┬────────┘        └─────────┬────────┘
         │                           │
         └────────────┬──────────────┘
                      ▼
           ┌──────────────────────┐
           │ OT-UPA-Insight       │
           │ Power Monitoring     │
           └──────────┬───────────┘
                      │
          ┌───────────┼───────────────┐
          ▼           ▼               ▼
       Overview     Device          History
                    Detail
          │           │               │
          ▼           ▼               ▼
        KPI          Live          Trend/Table
        Chart        Full Data     XLSX/CSV
        Devices      PQ
```

---

# 61. Data Ownership Diagram

```text
deviceId
└── Firmware authoritative

Telemetry
└── Meter + firmware authoritative

Display Name
Location
Description
Configured Meter Identity
└── Admin authoritative

Tariff
└── Admin authoritative

Online/Offline
└── Derived by web

Today kWh
Month kWh
Estimated Cost
└── Derived from meter data
```

---

# 62. Recommended First Coding Milestone

Jangan langsung mengerjakan seluruh feature.

Milestone pertama cukup:

```text
1. Create project registry entry
2. Add PowerMonitoringDashboard
3. Add normalized types
4. Add RTDB subscription
5. Render discovered devices
6. Render Unconfigured state
7. Add Admin Configure dialog
8. Add device detail route
```

Gunakan simulated RTDB payload bila hardware belum siap.

Jika milestone ini stabil, lanjut:

```text
history
energy delta
cost
charts
export
cleanup
security
firmware
```

Ini mengurangi risiko membuat dashboard besar sebelum kontrak device terbukti benar.

---

# 63. Source and Design References

## Repository

OT-UPA-Insight:

https://github.com/iwandwip/OT-UPA-Insight

Important paths:

```text
AGENTS.md
app/AGENTS.md
features/AGENTS.md
firebase/AGENTS.md

app/(dashboard)/projects/[id]/page.tsx
components/admin/project-dialog.tsx
lib/firebase/projects.ts

features/energy-monitoring/
features/tray-watcher/

firebase/firestore.rules
firebase/database.rules.json
```

Repository reviewed against `main` up to:

```text
6674652a9b35d2e337a760b9a0bc4ddefa6d7ac0
```

---

## Schneider Electric

PM5000 Series Installation and User Guide:

https://www.se.com/id/en/faqs/FA234023/

PM5000 Modbus Register List:

https://www.se.com/ie/en/faqs/FA234017/

PM5100 User Manual:

https://www.se.com/us/en/download/document/EAV15105-EN/

PM5300 User Manual:

https://www.se.com/us/en/download/document/EAV15107-EN/

PM5500 Power Quality:

https://productinfo.se.com/pm5500/595e2aa946e0fb0001f715da/PM5500%20User%20Manual/English/PM5500SeriesUserManualv02_0000044889.ditamap/%24/C_PQ_MeasurementsPM5500_0000034353

---

## Firebase

Realtime Database structure guidance:

https://firebase.google.com/docs/database/web/structure-data

Firestore best practices:

https://firebase.google.com/docs/firestore/best-practices

---

# 64. Final Implementation Principle

Gunakan prinsip berikut sebagai pagar selama coding:

```text
Generic Device Identity
        +
Dynamic Discovery
        +
Full Useful Live Visibility
        +
Lean Historical Storage
        +
No Meter Control
        +
Admin-owned Metadata
        +
Capability-based UI
        +
Existing Repo Patterns
```

Jika sebuah perubahan tidak mendukung salah satu tujuan di atas, pertanyakan apakah perubahan tersebut memang diperlukan untuk V1.

---

**End of PLAN.md**
