# Firmware OT-UPA-Insight

ESP32 mesh for tray and cooler. Bridge connects mesh to Firebase, Node reads sensors, Repeater extends range.

The web dashboard in `features/tray-watcher` and `features/cooler-monitor` reads live data from Realtime Database that Bridge writes.

---

## Device Inventory

| Device | Active Version | Role | Path | Status |
|--------|---------------|------|------|--------|
| UPATrayWatcher | V5 | Bridge, Node, Repeater | `firmware/UPATrayWatcher/UPATrayWatcherV5/` | active |
| UPACoolerMonitor | V4 | Bridge, Node, Repeater | `firmware/UPACoolerMonitor/UPACoolerMonitorV4/{Bridge,Node,Repeater}/` | active |
| UPABiscuitCounter | V1-V3 | single | `firmware/deprecated/UPABiscuitCounter/` and nested `deprecated/` archive | deprecated |
| UPAEnergyMonitoring | V0-V1 | single | `firmware/deprecated/UPAEnergyMonitoring/` and nested `deprecated/` archive | deprecated |

V5 and V4 are firmware you flash today. Deprecated folders keep older tray, cooler, biscuit-counter, and energy-monitoring versions for reference. Do not flash deprecated builds to production without review.

Per-device docs hold complete details:

- `firmware/UPATrayWatcher/UPATrayWatcherV5/README.md`: pins, mesh defaults, RTDB path, portal, slot timers, buzzer, troubleshooting
- `firmware/UPATrayWatcher/UPATrayWatcherV5/IK_OPERATOR.md`: V5 production operator instructions (12 minute flow, warning meanings)
- `firmware/UPACoolerMonitor/docs/01_WIFI_ROBUSTNESS_TEST_SCENARIOS.md` and `02_WIFI_FIREBASE_FLOWCHART.md`: WiFi test scenarios and flowcharts
- `firmware/arduino-rules.md`: Arduino file rules, 743 lines
- `firmware/AGENTS.md`: agent boundaries for this subtree

---

## Architecture

```mermaid
flowchart TB
    S1["Sensor S1/S2\nGPIO34/35 + DHT22"] --> Node["Node\nread ADC, compute slot,\ncontrol buzzer/relay"]
    Node --> Mesh["Mesh UPA-TrayWatcher\nprefix UPA-TrayWatcher\nport 5555 ch 2"]
    Mesh --> Rep["Repeater\nmesh loop only"]
    Node --> Bridge["Bridge\nWiFi station S22\nFirebase RTDB/Firestore"]
    Bridge --> RTDB["RTDB\n/projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/..."]
    RTDB --> Web["Web Dashboard\nTray Watcher / Cooler Monitor\nfeatures/*"]
    Bridge --> Hist["Firestore\n alarmHistory / resetHistory / crashLog"]
```

- Node does not know Firebase paths. Node sends JSON to Bridge over mesh, Bridge writes to RTDB.
- Repeater only joins mesh, it does not read sensors and does not write to Firebase.
- Multiple Bridges can run together when each has a different `bridgeDevId`. Nodes with the same `deviceId` remain safe because RTDB namespaces by `bridgeDevId`.

Active RTDB path documented in `firmware/UPATrayWatcher/UPATrayWatcherV5/README.md`:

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

Bridge sends status every 5 seconds: `online`, `up`, `rssi`, `fh`, `mfh`, `ip`, `fw`, `ntp`, `nodes`, `prefix`, `port`, `chan`, `ts`.

---

## Hardware Summary

Full pin details live in per-device READMEs. Root summary helps you check quickly.

### UPATrayWatcher V5 Node

| Function | Pin |
|----------|-----|
| Config button | GPIO14 |
| Config LED | GPIO27 |
| DHT22 data | GPIO25 |
| Analog sensor S1 | GPIO34 |
| Analog sensor S2 | GPIO35 |
| Buzzer relay | GPIO33 |
| Indicator relay | GPIO26 |
| Lamp S1 relay | GPIO32 |
| Lamp S2 relay | GPIO16 |

12-bit ADC 0 to 4095, default threshold 2000, invert enabled. Warning timers at 7, 8, 9, 10, 11 minutes, hold alarm 12 minutes. Order must satisfy `0 < w1 < w2 < w3 < w4 < w5 < holdMs`.

### Bridge and Repeater

| Function | Pin |
|----------|-----|
| Config button | GPIO14 |
| Config LED | GPIO27 |

Bridge uses WiFi station SSID `S22` with 8-character password `00000000`; Node and Repeater do not use WiFi during normal operation.

### Default Mesh and WiFi

| Role | Mesh prefix | Mesh pass | Port | Channel | WiFi station |
|------|-------------|-----------|------|---------|--------------|
| Bridge | UPA-TrayWatcher | 12345678 | 5555 | 2 | SSID S22 pass 00000000 |
| Node | UPA-TrayWatcher | 12345678 | 5555 | 2 | none |
| Repeater | UPA-TrayWatcher | 12345678 | 5555 | 2 | none |

`deviceId` defaults to `device-0`, `bridgeDevId` defaults to `bridge-0`, but firmware writes `BR-XXXXXX` from MAC when NVS is empty.

### UPACoolerMonitor V4

Node and Bridge hardware share the same button and LED pins (14/27). Cooler Node reads cooler LED state and controls power pulse, not tray sensors. Pin details live in `firmware/UPACoolerMonitor/UPACoolerMonitorV4/Node/Config.h` and `firmware/UPACoolerMonitor/UPACoolerMonitorV4/Bridge/Config.h`.

---

## Software Dependencies

### Board and IDE

- Arduino IDE 2.x
- `esp32` board package by Espressif (Boards Manager URL `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`)
- Flash baud 115200 for Serial Monitor

### Libraries

Vendored libraries live in `UPATrayWatcher/libraries/` and `UPACoolerMonitor/libraries/` (READ-ONLY). Do not edit files there. You may add a new library with standard Arduino layout when needed, but do not patch existing ones.

| Library | Used for | Notes |
|---------|----------|-------|
| Painless_Mesh / UPAMesh | Mesh between Bridge/Node/Repeater | UPATrayWatcher V5 uses UPAMesh |
| FirebaseClient, FirebaseJson, ESP_SSLClient | Write RTDB and Firestore from Bridge | Bridge only |
| ESP_Async_WebServer, Async_TCP | Config portal web | all roles |
| ArduinoJson | Mesh and config JSON | all roles |
| DHT_sensor_library, Adafruit_Unified_Sensor | Read DHT22 | Node |
| ESP32_SoftWire, VL53L0X | I2C legacy | deprecated V2 only, V5 does not use |
| TaskScheduler | Bridge task scheduling | Bridge |

Install extras through Library Manager when the board package does not include them. Library includes must appear in a `.ino` file or a header `.h` that a `.ino` includes. Includes that live only in `.cpp` do not get detected `arduino-rules.md`.

---

## Folder Structure

```
firmware/
├── README.md                    # this file: root map
├── AGENTS.md                    # agent boundaries for this subtree
├── arduino-rules.md             # .ino rules, 743 lines
├── UPATrayWatcher/
│   ├── UPATrayWatcherV5/        # active
│   │   ├── UPATrayWatcherV5Bridge/  # .ino + Config.h + Mesh/Firebase + data/
│   │   ├── UPATrayWatcherV5Node/    # .ino + SensorAnalog/DHT/Buzzer/Relay + data/
│   │   ├── UPATrayWatcherV5Repeater/
│   │   ├── generate_littlefs_images.py
│   │   ├── README.md
│   │   └── IK_OPERATOR.md
│   ├── deprecated/              # V0-V4 archive
│   ├── docs/                    # flowcharts and test scenarios
│   ├── libraries/               # vendor READ-ONLY
│   └── testing/
├── UPACoolerMonitor/
│   ├── UPACoolerMonitorV4/      # active Bridge/Node/Repeater
│   ├── deprecated/              # V0-V3 archive
│   └── docs/                    # WiFi robustness + flowchart
└── deprecated/
    ├── UPABiscuitCounter/       # V1-V3
    ├── UPAEnergyMonitoring/     # V0-V1
    └── USBDrivers/              # CH34x, CP210x
```

Common Arduino pitfall: main `.ino` must match its folder name `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Bridge/UPATrayWatcherV5Bridge.ino`. All other `.ino` files must live in the same folder, not in subfolders. `.h` and `.cpp` files may live in `src/` subfolders.

---

## Installation

### 1. Prepare IDE

1. Install Arduino IDE 2.x from arduino.cc.
2. Open File, Preferences, add esp32 Board Manager URL.
3. Open Boards Manager, search `esp32`, install.
4. Select board `ESP32 Dev Module`.

### 2. Prepare Libraries

Vendored libraries already exist in the repo, you do not need a manual install for V5/V4. When you add a new board, open Sketch, Include Library, Manage Libraries, search the name in the table above, install the requested version.

### 3. Build and Flash

Open the main file per role in Arduino IDE, then Upload.

- Bridge: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Bridge/UPATrayWatcherV5Bridge.ino`
- Node: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node/UPATrayWatcherV5Node.ino`
- Repeater: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Repeater/UPATrayWatcherV5Repeater.ino`
- Cooler Bridge: `firmware/UPACoolerMonitor/UPACoolerMonitorV4/Bridge/Bridge.ino`
- Cooler Node: `firmware/UPACoolerMonitor/UPACoolerMonitorV4/Node/Node.ino`
- Cooler Repeater: `firmware/UPACoolerMonitor/UPACoolerMonitorV4/Repeater/Repeater.ino`

CLI alternative:

```bash
arduino-cli compile --fqbn esp32:esp32:esp32 firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node
arduino-cli upload -p /dev/ttyUSB0 --fqbn esp32:esp32:esp32 firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node
```

### 4. LittleFS

Each role has a `data/` folder for the portal. Build a LittleFS image when you change `data/index.html`:

```bash
python3 firmware/UPATrayWatcher/UPATrayWatcherV5/generate_littlefs_images.py
```

The script creates `.littlefs.bin` per role with `min_spiffs` partition.

---

## Configuration

You have two configuration paths: Config Portal (AP web) and Serial CLI. Both save to NVS.

### Config Portal

Hold the config button while the device powers on:

| Role | Hold 5 seconds | Hold 10 seconds |
|------|----------------|-----------------|
| Bridge | enter portal | factory reset config and cache |
| Node | enter portal | factory reset config |
| Repeater | enter portal | factory reset config |

Portal SSID follows the role: `UPA-Config-Bridge-XXXXXX` timeout 5 minutes, `UPA-Config-Node-{deviceId}` timeout 10 minutes, `UPA-Config-Repeater-XXXXXX` timeout 5 minutes. Open Serial Monitor and send `PORTAL` to force portal entry.

Bridge fields: `bridgeDevId`, `prefix`, `pass`, `port`, `chan`, `staSsid`, `staPass`. Node fields: `did`, `prefix`, `pass`, `port`, `chan`, `sendIvl`, `dhtIvl`, `detThr`, `debMs`, `inv1` `inv2`, `holdMs` `w1` through `w5`. Repeater has only 4 mesh fields.

### Serial CLI

Open Serial Monitor at 115200 baud.

| Command | Action |
|---------|--------|
| `HELP` | show command list |
| `SHOW CONFIG` | show active config |
| `SET CONFIG <key> <value>` | change one key, save NVS, reboot |
| `RESET CONFIG` | clear config for that role, reboot |
| `REBOOT` | reboot |
| `PORTAL` | set portal flag, reboot into portal |

Example:

```
SET CONFIG bridgeDevId bridge-0
SET CONFIG prefix UPA-TrayWatcher-LineA
SET CONFIG staSsid S22
SET CONFIG did device-0
```

### NVS Note

A new firmware flash does not clear NVS. Old IDs `bridge-0` or `device-0` remain. Change through portal or `SET CONFIG` when you need a new ID. Factory reset clears NVS for that role.

---

## How to Use

1. Flash Bridge, Node, Repeater with the same version (V5 for tray, V4 for cooler).
2. Power Bridge first, wait for heartbeat at RTDB `gateways/{bridgeDevId}/status`.
3. Power Node, verify it appears on the dashboard under the same gateway.
4. Check Serial Monitor on each device: mesh join logs, `SHOW CONFIG` matches across roles for prefix, pass, port, channel.
5. Test Node sensor: cover S1, timer starts, move to S2, timer follows.

---

## Troubleshooting

| Problem | Check |
|---------|-------|
| Node missing on dashboard | prefix, pass, port, channel match between Node and Bridge. Bridge has WiFi station. `bridgeDevId` visible at RTDB `gateways`. `did` is not empty. |
| Gateway stale | Bridge WiFi lost, Firebase credentials wrong in `Bridge/Config.h`, check `SHOW CONFIG` and Bridge log every 5 seconds. |
| Dashboard command not ACKed | Node still meshed to the same Bridge. Do not send cross-gateway. Check `deviceId` and `control` path. See Bridge log `CFG` or `CMD`. |
| Device uses old ID | NVS still holds old ID. Change through portal or `SET CONFIG bridgeDevId` then reboot, or factory reset for 10 seconds. |
| Buzzer stays on after tray leaves | S1 or S2 area still blocked or ADC threshold wrong. Clear area, check `detThr`. |
| LittleFS portal missing | Image not flashed. Run `generate_littlefs_images.py` and upload LittleFS. |

---

## Boundaries and Security

- Do not import `firmware/` into the web app. Web and firmware builds stay separate `AGENTS.md`.
- Do not edit files in vendored `libraries/`. Only add new libraries when needed.
- Do not commit `.env` or real Firebase credentials. Use placeholders in `Config.h`.
- Deprecated `UPABiscuitCounter` and `UPAEnergyMonitoring` are archives only. Do not merge into active without review.

---

## License

Internal. PT Ultra Prima Abadi (OT Group). Do not distribute firmware outside the company.

---

## Contact

- Department: Engineering (Project/RnD), PT Ultra Prima Abadi, Pandaan
- For field issues, check `IK_OPERATOR.md` first, then reach technicians through internal channels.
