# UPA Power Monitoring Integration Checkpoints

Dokumen ini mencatat status berdasarkan source code yang ada, bukan asumsi hardware.

## Status Legend

- `[x]` Implemented di source dan/atau unit test.
- `[~]` Implemented sebagian atau belum diverifikasi di hardware.
- `[ ]` Belum implemented.
- `[!]` Risiko production atau kontradiksi yang perlu dibereskan.

## Firmware: Modbus RTU

- `[x]` Profile PM5330: `UPAPowerMonitorV1/PM5330Config.h`.
- `[x]` Profile PM5500: `UPAPowerMonitorV1/PM5500Config.h`.
- `[x]` Default profile PM5500: `UPAPowerMonitorV1/Config.h:16-18`.
- `[x]` Voltage register `3036`, unit V.
- `[x]` Current register `3010`, unit A.
- `[x]` Active power register `3060`, unit kW.
- `[x]` Power factor register `3084`.
- `[x]` Frequency register `3110`, unit Hz.
- `[x]` Energy register `2700`, Float32 cumulative kWh.
- `[x]` Register documentation address dikonversi ke wire address dengan `-1`.
- `[x]` Polling setiap 10 detik.
- `[x]` Invalid Float32 menjadi unavailable/null.
- `[x]` Error timeout, illegal address, dan CRC untuk pembacaan energy.
- `[x]` Quality `good`, `degraded`, dan `error`.
- `[~]` Validasi dengan meter PM5330 fisik.
- `[~]` Validasi dengan meter PM5500 fisik.
- `[~]` Hardware test timeout, CRC, dan response register.

Evidence:

- `UPAPowerMonitorV1/Config.h:13-25,37,61-72`
- `UPAPowerMonitorV1/ModbusPM.ino:1-97`
- `UPAPowerMonitorV1/PM5330Config.h:4-23`
- `UPAPowerMonitorV1/PM5500Config.h:4-24`

## Firmware: Telemetry Contract

- `[x]` `power` adalah kW.
- `[x]` `energy` adalah cumulative kWh.
- `[x]` `timestamp` adalah Unix epoch milliseconds setelah NTP siap.
- `[x]` `voltage` adalah V.
- `[x]` `current` adalah A.
- `[x]` `powerFactor` adalah nilai tanpa unit.
- `[x]` `frequency` adalah Hz.
- `[x]` `quality` dan `error` ikut dikirim.
- `[x]` Payload telemetry flat, sama untuk endpoint lokal dan Firebase.
- `[ ]` THD voltage.
- `[ ]` THD current.
- `[ ]` Voltage unbalance.
- `[ ]` Current unbalance.

Evidence:

- `UPAPowerMonitorV1/ReadingStore.ino:10-44`
- `UPAPowerMonitorV1/ModbusPM.ino:35-97`
- `README.md:24-29`

## Firmware: WiFi

- `[x]` AP + STA mode: `UPAPowerMonitorV1.ino:110-114`.
- `[x]` AP SSID `UPA-PowerMonitor-Config`.
- `[x]` AP password `upa-power`.
- `[x]` AP IP `192.168.4.1`.
- `[x]` STA SSID/password dibaca dari NVS.
- `[x]` Reconnect non-blocking setiap 30 detik.
- `[x]` Connect timeout 15 detik.
- `[x]` AP tetap aktif ketika STA belum terhubung.
- `[~]` Hardware test reconnect.
- `[~]` Hardware test SSID/password salah.
- `[~]` Hardware test reboot dengan konfigurasi NVS.
- `[ ]` Captive portal DNS.

Evidence:

- `UPAPowerMonitorV1/Config.h:39-59`
- `UPAPowerMonitorV1/NetworkFirebase.ino:39-95`
- `UPAPowerMonitorV1/UPAPowerMonitorV1.ino:110-114`

## Firmware: NVS Configuration

- `[x]` Namespace `power-cfg`.
- `[x]` NVS key `ssid`.
- `[x]` NVS key `pass`.
- `[x]` NVS key `deviceId`.
- `[x]` NVS key `fbEmail`.
- `[x]` NVS key `fbPass`.
- `[x]` HTTP `POST /save` menyimpan config.
- `[x]` Serial `SET CONFIG` menyimpan config.
- `[x]` Device ID divalidasi dan menolak karakter path RTDB.
- `[!]` Credential disimpan plaintext di NVS.
- `[~]` Belum ada test persistence NVS di hardware.

Evidence:

- `UPAPowerMonitorV1/NetworkFirebase.ino:30-46,210-228`
- `UPAPowerMonitorV1/LocalWeb.ino:34-50`
- `UPAPowerMonitorV1/SerialCli.ino:24-53`

## Firmware: NTP

- `[x]` NTP server `pool.ntp.org` dan `time.nist.gov`.
- `[x]` Retry NTP setiap 30 detik.
- `[x]` Callback menandai `ntpSynced`.
- `[x]` Firebase tidak diinisialisasi sebelum waktu valid.
- `[x]` Timestamp invalid sebelum NTP dikirim sebagai `0` secara lokal.
- `[~]` Hardware test NTP sync.
- `[~]` Hardware test NTP failure.
- `[~]` Hardware test reboot sebelum NTP selesai.

Evidence: `UPAPowerMonitorV1/NetworkFirebase.ino:24-28,64-78,102-107,173-184`.

## Firmware: Firebase RTDB

- `[x]` FirebaseClient async.
- `[x]` Email/password Firebase Auth.
- `[x]` Firebase app loop.
- `[x]` Queue threshold sebelum enqueue write.
- `[x]` Publish `latest` ke `/projects/power-monitoring/devices/{deviceId}/latest`.
- `[x]` Publish `reported` ke `/projects/power-monitoring/devices/{deviceId}/reported`.
- `[x]` `reported.meterFamily`.
- `[x]` `reported.firmware`.
- `[x]` `reported.capabilities`.
- `[x]` Retry ketika write gagal.
- `[x]` Session generation mencegah callback session lama mengubah state baru.
- `[x]` Revision counter menjaga telemetry terbaru saat write async masih berjalan.
- `[~]` Hardware test Firebase Auth.
- `[~]` Hardware test RTDB write.
- `[~]` Hardware test reconnect dan auth expiry.
- `[ ]` Durable offline queue.
- `[!]` Shared Firebase account hanya cocok untuk pilot.
- `[!]` TLS certificate validation belum aktif; source memakai `sslClient.setInsecure()`.

Evidence: `UPAPowerMonitorV1/NetworkFirebase.ino:9-21,109-207`.

## Firmware: Local Dashboard and API

- `[x]` LittleFS mount.
- `[x]` Dashboard lokal dari `data/index.html`.
- `[x]` `GET /api/reading`.
- `[x]` Tampilan voltage, current, power, energy, power factor, frequency.
- `[x]` Tampilan quality dan error.
- `[x]` Dashboard refresh setiap 3 detik.
- `[~]` Browser test melalui AP hardware.

Evidence:

- `UPAPowerMonitorV1/LocalWeb.ino:7-18,90-91`
- `UPAPowerMonitorV1/data/index.html:21-53`

## Firmware: Config Portal

- `[x]` `GET /config` mengembalikan config non-secret.
- `[x]` `POST /save` menerima SSID, password, device ID, email, dan Firebase password.
- `[x]` `GET /portal` mengembalikan instruksi endpoint.
- `[x]` Endpoint config dibatasi subnet AP.
- `[ ]` Halaman HTML config.
- `[ ]` Form SSID/password.
- `[ ]` Form Firebase credentials.
- `[ ]` Tombol Save browser.
- `[ ]` Tampilan status STA/Firebase/NTP.
- `[ ]` Captive portal.
- `[!]` Proteksi hanya IP subnet, tanpa authentication tambahan.


Evidence: `UPAPowerMonitorV1/LocalWeb.ino:1-58`, `UPAPowerMonitorV1/data/index.html:1-55`.

## Firmware: OTA

- `[x]` `POST /update` menerima upload firmware.
- `[x]` `Update.begin()`.
- `[x]` `Update.write()`.
- `[x]` `Update.end(true)`.
- `[x]` Restart setelah upload berhasil.
- `[x]` Endpoint dibatasi subnet AP.
- `[ ]` Halaman HTML OTA.
- `[ ]` File picker.
- `[ ]` Progress upload.
- `[ ]` Firmware version check.
- `[ ]` Signature verification.
- `[ ]` Checksum policy.
- `[ ]` Rollback jika firmware gagal boot.
- `[!]` OTA tidak memiliki authentication dan signature.
- `[!]` OTA berjalan melalui HTTP lokal.
- `[~]` Belum diuji pada board nyata.


Evidence: `UPAPowerMonitorV1/LocalWeb.ino:60-88`.

## Firmware: Serial CLI

- `[x]` `SHOW`.
- `[x]` `POLL`.
- `[x]` `SHOW CONFIG`.
- `[x]` `SET CONFIG`.
- `[x]` `PORTAL`.
- `[x]` `REBOOT`.
- `[x]` Preservasi case credential.
- `[x]` Validasi device ID.
- `[~]` Belum diuji melalui Serial Monitor hardware.

Evidence: `UPAPowerMonitorV1/SerialCli.ino:1-57`.

## Web: Realtime

- `[x]` Subscribe RTDB `/projects/power-monitoring/devices`.
- `[x]` Baca `latest`.
- `[x]` Baca `reported`.
- `[x]` Normalisasi numeric telemetry.
- `[x]` Normalisasi `quality` dan `error`.
- `[x]` Filter meter family dan capabilities yang tidak dikenal.
- `[x]` Merge realtime data dengan Firestore device config berdasarkan `deviceId`.
- `[x]` Status online jika umur telemetry <= 60 detik.
- `[x]` Status offline jika lebih lama.
- `[x]` Status unknown jika tidak ada timestamp atau timestamp future ekstrem.


- `features/power-monitoring/data/realtime.ts:8-53`
- `features/power-monitoring/lib/reading-normalizer.ts:3-28`
- `features/power-monitoring/lib/merge-devices.ts:4-23`
- `features/power-monitoring/lib/device-status.ts:1-10`

## Web: Dashboard

- `[x]` Dashboard project `power-monitoring` terdaftar di dispatcher.
- `[x]` Total active power dalam kW.
- `[x]` Total hanya menghitung device online.
- `[x]` Device disabled tidak dihitung.
- `[x]` Device card menampilkan kW.
- `[x]` Device detail menampilkan kW dan cumulative kWh.
- `[x]` Detail menampilkan Good, Degraded, Error, Offline.
- `[x]` Detail menampilkan meter family dan firmware.
- `[x]` Admin dapat mengatur device config.
- `[x]` Admin dapat mengatur tariff global.
- `[~]` Browser QA dengan Firebase device nyata.
- `[ ]` Energy hari ini; KPI masih `-`.
- `[ ]` Energy bulan ini; KPI masih `-`.
- `[ ]` Estimasi biaya; KPI masih `-`.
- `[ ]` Alert threshold.
- `[ ]` Notification system.
- `[ ]` Export report.


- `app/(dashboard)/projects/[id]/page.tsx:148-157`
- `features/power-monitoring/ui/dashboard.tsx:40-69`
- `features/power-monitoring/ui/device-card.tsx:19-30`
- `features/power-monitoring/ui/device-detail.tsx:30-64`

## Web: Device Configuration

- `[x]` Firestore path `projects/power-monitoring/devices/{deviceId}`.
- `[x]` Display name.
- `[x]` Location.
- `[x]` Meter family.
- `[x]` Meter model.
- `[x]` Description.
- `[x]` Capabilities.
- `[x]` Enabled/disabled.
- `[x]` Admin edit.
- `[x]` Admin delete.
- `[!]` Web config tidak mengubah WiFi firmware.
- `[!]` Web config tidak mengubah Firebase credentials firmware.
- `[!]` Web config tidak menjalankan OTA firmware.


## Web: History

- `[x]` Firestore history model.
- `[x]` Firestore bounded range query.
- `[x]` History chart.
- `[x]` History table.
- `[x]` Device Energy tab.
- `[x]` Overview history charts.
- `[x]` Development seed script.
- `[ ]` Firmware to RTDB to Firestore collector.
- `[ ]` Automatic 15-minute production persistence.
- `[ ]` Production history writer.
- `[!]` Firmware realtime saat ini tidak mengisi Firestore history otomatis.


```text
projects/power-monitoring/devices/{deviceId}/history/{intervalKey}
```


- `features/power-monitoring/data/history-firestore.ts:14-43`
- `features/power-monitoring/hooks/use-overview-history.ts:18-65`
- `scripts/seed-power-history.ts:102-125`

## Web: Simulator

- `[x]` RTDB simulator.
- `[x]` Power simulator memakai kW.
- `[x]` Energy simulator memakai cumulative kWh.
- `[x]` Timestamp simulator memakai epoch milliseconds.
- `[x]` Simulator mengirim `quality: "good"` dan `error: ""`.
- `[x]` Simulator mengirim reported metadata.
- `[x]` Simulator mencegah write overlap.
- `[x]` Simulator tests.


## Known Contradictions and Bugs

- `[!]` History reader/seed memakai `projects/power-monitoring/devices/{deviceId}/history`, tetapi delete memakai `projects/power-monitoring/history/{deviceId}/points`.
  - Reader: `features/power-monitoring/data/history-firestore.ts:16-18`
  - Delete: `features/power-monitoring/data/devices-firestore.ts:81-85`
- `[!]` README bench masih menyebut AP `UPA-PowerMonitor`, sedangkan code memakai `UPA-PowerMonitor-Config`.
  - README: `firmware/UPAPowerMonitoring/README.md:190`
  - Code: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/Config.h:53-56`
- `[!]` `Config.h` masih memakai pin bench GPIO25/GPIO32/GPIO33.
  - Code: `UPAPowerMonitorV1/Config.h:31-35`
  - Production ESP32-S3 mapping di README berbeda: `README.md:217-231`
- `[!]` Firebase inventory belum mencatat path power-monitoring.
  - `firebase/README.md:74-90`
- `[!]` Default project seed tidak memasukkan `power-monitoring`.
  - `lib/firebase/seed-projects.ts:10-55`
- `[!]` RTDB rules masih global public read/write.
  - `firebase/database.rules.json:1-6`

## Production Security Blockers

- `[ ]` RTDB authenticated read rules.
- `[ ]` RTDB device-scoped write rules.
- `[ ]` RTDB schema validation.
- `[ ]` Per-device Firebase credentials.
- `[ ]` Firebase custom token/provisioning.
- `[ ]` TLS CA validation.
- `[ ]` Unique AP password per device.
- `[ ]` Portal authentication.
- `[ ]` OTA authentication.
- `[ ]` OTA signature verification.
- `[ ]` OTA rollback strategy.
- `[ ]` Credential rotation.


## Verification Status

- `[x]` Web focused tests pernah pass.
- `[x]` Simulator tests pernah pass.
- `[x]` ESLint pernah pass.
- `[x]` TypeScript check pernah pass.
- `[x]` Next.js production build pernah pass.
- `[x]` C++ decoder/profile tests pernah pass.
- `[x]` `git diff --check` pernah pass.
- `[ ]` Arduino sketch compile penuh dengan ESP32 toolchain.
- `[ ]` Flash firmware ke board.
- `[ ]` Test RS485 dengan meter nyata.
- `[ ]` Test WiFi STA/NTP dengan board.
- `[ ]` Test Firebase RTDB dengan board.
- `[ ]` Test config API dengan board.
- `[ ]` Test OTA dengan board.
- `[ ]` Test reboot/power-loss recovery.


## Recommended Next Checkpoints

1. Perbaiki path cleanup history.
2. Samakan nama AP di README dan `Config.h`.
3. Putuskan dan terapkan mapping board production.
4. Install Arduino ESP32 toolchain dan compile sketch penuh.
5. Flash board bench dan validasi Modbus.
6. Validasi WiFi STA, NTP, Firebase, reconnect, dan error handling.
7. Tambahkan halaman config portal.
8. Tambahkan halaman OTA upload.
9. Harden RTDB rules.
10. Ganti shared Firebase account dengan credential per device.
11. Aktifkan TLS certificate validation.
12. Tambahkan history collector jika history production dibutuhkan.
