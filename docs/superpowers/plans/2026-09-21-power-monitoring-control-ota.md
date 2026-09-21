# Power Monitoring Control and OTA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Power Monitor firmware identifiable by immutable ID, provision WiFi locally through GPIO4 button portal, accept constrained web configuration, and receive cloud OTA commands.

**Architecture:** Firmware keeps telemetry on `/projects/power-monitoring/devices/{deviceId}/latest` and metadata on `reported`. Web writes a desired control document and firmware polls, validates, persists, reboots, then acknowledges through `controlStatus`. WiFi provisioning stays local through a temporary AP; cloud OTA uses Firebase Storage plus RTDB command state.

**Tech Stack:** ESP32 Arduino, Preferences, ESPAsyncWebServer, FirebaseClient 2.x, Firebase RTDB and Storage, Next.js 16, React 19, Firebase JS SDK, TypeScript strict.

## Global Constraints

- Immutable compile-time identity is `UPA-PWR-001`; it is never editable through NVS, portal, serial CLI, or web.
- Preserve bench RS485 mapping: TX GPIO25, RX GPIO32, DE/RE GPIO33.
- Local portal only edits WiFi SSID/password; GPIO4 is active-low button, GPIO27 is active-high external LED.
- Hold button five seconds to enter portal; hold ten seconds to erase only WiFi settings then enter portal.
- Firmware pilot authentication is shared compile-time Firebase credentials; do not add real secrets to source.
- Web control may change only PM5330/PM5500 profile, Modbus slave ID, baud, serial mode, and polling interval.
- History collection, tariff/cost calculation, and Firebase rule deployment are out of scope.
- Cloud OTA must target `firmware/power-monitoring/UPAPowerMonitorV1/{version}.bin`, report state, and require OTA-capable partition hardware validation.
- No production security claim while RTDB rules are open and firmware transport uses `setInsecure()`.

---

### Task 1: Immutable Identity and Local WiFi Portal

**Files:**
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Config.h`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/UPAPowerMonitorV1.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/LocalWeb.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/SerialCli.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/data/index.html`
- Modify: `firmware/UPAPowerMonitoring/README.md`

**Interfaces:**
- Produces compile-time `DEVICE_ID`, portal mode state, `startConfigPortal()`, `serviceConfigButton()`, and NVS keys only for WiFi.
- Consumes existing `Preferences`, `AsyncWebServer`, `LittleFS`, `WiFi`, and Firebase telemetry helpers.

- [ ] Remove mutable `deviceId`, Firebase email, and Firebase password configuration from NVS, HTTP, and serial paths.
- [ ] Add compile-time device identity and pilot Firebase build constants without committing new credentials.
- [ ] Add GPIO4 button state machine, GPIO27 LED states, five/ten-second release actions, persistent portal flag, and five-minute timeout.
- [ ] Start normal mode as STA only; first boot/no SSID and portal flag start temporary AP portal.
- [ ] Add local HTML WiFi form using `GET /config` and `POST /save`; save only SSID/password and reboot.
- [ ] Update README wiring and operator steps.
- [ ] Compile sketch when Arduino CLI is available; otherwise run existing C++ profile/decoder tests and record hardware validation gap.

### Task 2: Firmware Control Contract and Web Admin UI

**Files:**
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Config.h`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/ModbusPM.ino`
- Create: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/RemoteControl.ino`
- Modify: `features/power-monitoring/model/types.ts`
- Modify: `features/power-monitoring/data/realtime.ts`
- Create: `features/power-monitoring/data/device-control.ts`
- Create: `features/power-monitoring/ui/device-runtime-config-dialog.tsx`
- Modify: `features/power-monitoring/ui/device-detail.tsx`
- Modify: `features/power-monitoring/lib/power-monitoring.test.ts`

**Interfaces:**
- Web writes `PowerDeviceControl` to `/projects/power-monitoring/devices/{deviceId}/control`.
- Firmware writes `PowerDeviceControlStatus` to `/projects/power-monitoring/devices/{deviceId}/controlStatus`.
- Control envelope includes `requestId`, `requestedAt`, `meterProfile`, `modbusSlaveId`, `baudRate`, `serialConfig`, and `pollIntervalMs`.

- [ ] Add failing normalization tests for reported control metadata and allowed control fields.
- [ ] Implement strict control model and web RTDB writer/subscriber.
- [ ] Add admin-only runtime config dialog with fixed select options and ack/error display.
- [ ] Add firmware async control polling, request-id deduplication, field validation, NVS persistence, reboot scheduling, and status ACK/error write.
- [ ] Ensure physical RS485 GPIO mapping is not remote configurable.
- [ ] Run focused tests, lint, and TypeScript check.

### Task 3: Cloud OTA Command and UI

**Files:**
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/UPAPowerMonitorV1.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Config.h`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`
- Create: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Ota.ino`
- Create: `features/power-monitoring/data/firmware-ota.ts`
- Create: `features/power-monitoring/ui/firmware-ota-panel.tsx`
- Modify: `features/power-monitoring/ui/device-detail.tsx`
- Modify: `features/power-monitoring/lib/power-monitoring.test.ts`

**Interfaces:**
- Firmware metadata exposes `firmwareVersion`, `schemaVersion`, `deviceId`, and `meterModel`.
- Web stores release metadata under `/projects/power-monitoring/firmware/latest` and history under `/projects/power-monitoring/firmware/history/{id}`.
- OTA control extends `PowerDeviceControl` with `otaRequestId`, `otaVersion`, and `otaPath`; status exposes `otaState`, `otaProgress`, and `otaError`.

- [ ] Add failing web validation tests for OTA metadata/path/version.
- [ ] Add Firebase Storage upload limited to `.bin`, five MB, and role-specific object path.
- [ ] Add admin-only OTA panel with upload progress, command action, and device status.
- [ ] Enable FirebaseClient Storage/OTA, bind `Storage`, and implement one active OTA task with callback progress/error/reboot state.
- [ ] Require explicit OTA-capable board/partition check before operator rollout; retain local HTTP OTA as bench recovery.
- [ ] Run focused tests, lint, and TypeScript check.

### Task 4: Metadata and Cleanup

**Files:**
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`
- Modify: `features/power-monitoring/model/types.ts`
- Modify: `features/power-monitoring/data/realtime.ts`
- Modify: `features/power-monitoring/data/devices-firestore.ts`
- Modify: `features/power-monitoring/lib/power-monitoring.test.ts`
- Modify: `firmware/UPAPowerMonitoring/README.md`

**Interfaces:**
- `reported` supports `deviceId`, `firmwareVersion`, `schemaVersion`, `meterFamily`, `meterModel`, and capabilities while accepting old payloads.

- [ ] Add reported metadata normalizer tests for valid/invalid optional fields and legacy firmware payload compatibility.
- [ ] Publish complete reported metadata from firmware.
- [ ] Fix device deletion to target `projects/{projectId}/devices/{deviceId}/history`.
- [ ] Update firmware README paths, portal behavior, and pilot security limitations.
- [ ] Run focused tests, `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, firmware C++ tests, and `git diff --check`.
