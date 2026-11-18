# UPA Power Monitoring Firmware

Firmware Modbus RTU untuk PowerLogic PM5330 dan PM5500 melalui RS485.

## UPAPowerMonitorV1

Path sketch:

```text
firmware/UPAPowerMonitoring/UPAPowerMonitorV1/
```

V1 berjalan lokal dan dapat mengirim telemetry realtime ke Firebase:

- Modbus RTU ke PowerLogic PM5330 atau PM5500
- Serial output untuk diagnostics
- WiFi STA untuk mode normal
- Temporary WiFi AP lokal untuk provisioning dan recovery OTA
- Dashboard LittleFS
- JSON endpoint `/api/reading`
- Firebase RTDB `latest` telemetry dan `reported` metadata setelah NTP sync
- Config portal lokal (`/config`, `/save`) dan OTA (`/update`)

### Power Reading Source

Default firmware membaca data real dari power meter melalui Modbus. Untuk bench
test tanpa meter, ubah mode di `UPAPowerMonitorV1/Config.h`:

```cpp
#define UPA_PM_READING_MODE UPA_PM_READING_MODE_DUMMY
```

Kembalikan ke `UPA_PM_READING_MODE_REAL` sebelum build real atau release. Mode
dummy melewati inisialisasi RS485 dan mengisi voltage, current, power, energy,
power factor, serta frequency dengan data uji. Nilai energy bertambah selama
firmware berjalan. Release build menolak mode dummy saat compile.

### Arduino IDE Dependencies

Install library berikut melalui **Library Manager** Arduino IDE:

- `FirebaseClient` version `2.2.9`
- `ESP_SSLClient` version `3.1.3`

Sketch memakai include library standar. Jangan memakai path langsung ke
`UPATrayWatcher/libraries`; header internal `FirebaseClient` memerlukan library
terdaftar dengan benar agar root `src` masuk include path.

### Cloud OTA Release Contract

`Config.h` defaults to firmware version `1.0.0` for current bench builds. Release
version must be an exact `X.Y.Z` semantic version with no leading zeroes. Build
the binary with same version passed through `UPA_PM_FIRMWARE_VERSION`, then
upload it from Power Monitoring using that version. Pilot Firebase credentials
are also build-time macros; never commit real values. Example for release `1.2.3`:

```bash
arduino-cli compile --fqbn esp32:esp32:esp32 \
  --build-property 'compiler.cpp.extra_flags=-DUPA_PM_RELEASE_BUILD -DUPA_PM_FIRMWARE_VERSION=\"1.2.3\" -DUPA_PM_PILOT_EMAIL=\"pilot@example.com\" -DUPA_PM_PILOT_PASSWORD=\"build-only-secret\"' \
  firmware/UPAPowerMonitoring/UPAPowerMonitorV1
```

Upload resulting `.bin` as version `1.2.3`. Firmware reports `firmwareVersion`
from this compile flag, and cloud OTA accepts only matching path
`firmware/power-monitoring/UPAPowerMonitorV1/1.2.3.bin`.

Firmware downloads the binary over HTTPS from the Supabase Storage public bucket
configured by `FIRMWARE_OTA_BASE_URL` in `Config.h`. The web uploader publishes
the object and the RTDB metadata (`latest` plus `history`). RTDB keys reject
`.` characters, so history keys replace dots with underscores; release `1.2.3`
is stored at `projects/power-monitoring/firmware/history/1_2_3`. The device
verifies the exact path, rejects files over 5 MB, streams into the inactive OTA
partition, then reboots after the `success` status reaches RTDB. TLS certificate
validation is still disabled on the pilot, same as the Firebase transport.

Identity perangkat adalah `UPA-PWR-001` dan dikompilasi ke firmware. Identity
serta kredensial Firebase pilot tidak dapat diubah lewat NVS, portal, atau
Serial CLI. Isi `UPA_PM_PILOT_EMAIL` dan `UPA_PM_PILOT_PASSWORD` saat build
tanpa memasukkan kredensial nyata ke source control.

### WiFi Provisioning

Normal mode memakai default WiFi STA `TEKNIK RND` dengan password `11223344`.
Jika SSID belum tersimpan atau flag portal terset, perangkat membuat AP
`UPA-Config-Power-UPA-PWR-001` tanpa password di `192.168.4.1` selama lima
menit. Hubungkan ke AP, buka `http://192.168.4.1/config`, masukkan SSID dan
password, lalu perangkat reboot ke mode STA. Endpoint `/api/reading` tetap
tersedia. Endpoint recovery `/update` hanya aktif untuk client AP saat portal
berjalan.

| Function | Pin | Logic |
|----------|-----|-------|
| Config button | GPIO4 | active-low, `INPUT_PULLUP` |
| Config LED | GPIO27 | active-high |

- Lepaskan button setelah tahan 5-<10 detik: set flag portal, lalu reboot.
- Lepaskan button setelah tahan 10 detik atau lebih: hapus hanya SSID/password,
  set flag portal, lalu reboot.
- LED menyala selama portal aktif. Portal timeout lima menit lalu reboot normal.

Firebase memakai payload flat yang sama dengan endpoint lokal:

- `power` dalam kW
- `energy` cumulative kWh
- `timestamp` Unix epoch milliseconds
- `quality` dan `error` status pembacaan

Pilot setup memakai satu akun Firebase bersama. Ini bukan isolasi device-level dan
tidak boleh dianggap production security. TLS certificate validation juga belum
diaktifkan pada pilot.

## Meter Profile

V1 memakai compile-time profile:

- `PM5330Config.h` melalui selector `UPA_PM_PROFILE_PM5330`
- `PM5500Config.h` melalui selector `UPA_PM_PROFILE_PM5500`

Default `Config.h` adalah profile PM5500. Untuk bench PM5330, ubah selector ke
`UPA_PM_PROFILE_PM5330` sebelum compile/upload.

Parameter mengikuti Summary screen meter:

- `Vavg`: register `3036`, Voltage L-N Average, V
- `Iavg`: register `3010`, Current Average, A
- `Ptot`: register `3060`, Active Power Total, kW
- `PF`: register `3084`, Schneider `4Q_FP_PF`
- `Frequency`: register `3110`, Hz
- `EDel`: register `2700`, Float32 kWh, enabled

Kedua profile memakai `Vavg` L-N Average pada register `3036`, agar nilai
firmware mengikuti nilai Vavg yang tampil pada layar meter. Jangan mengganti
ke register L-L `3026` untuk profile ini.

Register dokumentasi Schneider satu-based. Modbus wire address adalah register
dokumentasi dikurangi satu.

## Bench Test

Bench test memakai ESP32 Dev Module klasik, bukan Waveshare ESP32-S3-ETH.

Mapping MAX485 eksternal:

```text
ESP GPIO25 -> MAX485 DI
ESP GPIO32 <- MAX485 RO
ESP GPIO33 -> MAX485 DE + RE
ESP GND    -> MAX485 GND
MAX485 non-inverting/inverting -> meter D1(+)/D0(-)
```

### RS485 Wiring Schematic

Meter RS485 terminals use vendor-specific labels. Follow electrical function:

- `D1 (+)` = data positive
- `D0 (-)` = data negative
- `C` = Modbus common/reference
- Shield = cable shield, grounded at one end only

```mermaid
flowchart LR
    ESP["ESP32 Dev Module"]
    MAX["MAX485 external module"]
    PM["Selected PowerLogic meter RS485"]

    ESP25["GPIO25 TX"] -->|DI| MAX
    MAX -->|RO| ESP32["GPIO32 RX"]
    ESP33["GPIO33"] -->|DE + /RE\nHIGH=TX, LOW=RX| MAX
    ESPGND["ESP GND"] ---|common reference| MAXGND["MAX485 GND"]
    MAXGND ---|signal common| PMC["C"]
    MAXA["A"] -->|non-inverting| PMPLUS["D1 (+)"]
    MAXB["B"] -->|inverting| PMMINUS["D0 (-)"]
    MAX --- MAXB
    MAX --- MAXA
```

Physical wiring:

```text
ESP32 Dev Module              MAX485 module                 Selected PowerLogic meter
----------------              -------------                 ------
GPIO25  --------------------> DI
GPIO32  <--------------------- RO
GPIO33  ---------------------> DE + /RE
GND     ----------------------- GND ----------------------> C

                                A -------------------------> D1 (+)
                                B -------------------------> D0 (-)

Cable shield ------------------------------------------------> ground at one end only
```

Use a twisted pair for `D1 (+)` and `D0 (-)`, plus a dedicated insulated
conductor for `C`.

### RS485 Polarity Naming Note

RS485 nomenclature is not consistent between vendors:

- MAX485 datasheet: `A` = non-inverting, `B` = inverting.
- Schneider meter positive/non-inverting terminal = transceiver non-inverting output.
- Schneider meter negative/inverting terminal = transceiver inverting output.
- Some industrial documentation uses `A = D-` and `B = D+`.

Do not rely on `A/B` letters alone. Follow electrical function: non-inverting
to non-inverting, inverting to inverting. For the MAX485 module used in this
bench test:

```text
MAX485 A    -> meter RS485 positive/non-inverting terminal
MAX485 B    -> meter RS485 negative/inverting terminal
MAX485 GND  -> meter RS485 common
```

Reversed polarity usually does not damage the transceiver, but Modbus will not
receive a valid response. Power down before swapping only the two data wires.

For a 5V MAX485 module, do not connect its `RO` output directly to ESP32
`GPIO32`; ESP32 GPIO is not 5V-tolerant. Use a 3.3V transceiver such as MAX3485,
or add a level shifter/voltage divider on `RO -> GPIO32`. The 3.3V ESP32 output
to `DI` is normally acceptable for a 5V MAX485 input.

Install 120 ohm termination only at the two physical ends of the RS485 bus. If
the MAX485 module has an onboard termination resistor, enable it only when the
module is physically at a bus end. Do not connect `C` to `A`, `B`, or the
meter voltage input terminals.

DE dan RE disatukan:

- HIGH: transmit
- LOW: receive

Serial Modbus:

- Slave ID: `1`
- Baud: `19200`
- Format: `8E1`
- Poll interval: `10 seconds`

### MAX485 Logic Safety

ESP32 GPIO tidak 5V-tolerant. MAX485 module 5V dapat mengeluarkan level 5V pada
pin `RO`, sehingga jangan hubungkan langsung ke ESP32 tanpa memastikan levelnya
aman.

Pilihan aman:

- Pakai transceiver 3.3V seperti MAX3485.
- Pakai MAX485 pada 5V dengan level shifter atau voltage divider pada jalur
  `RO -> GPIO32`.
- Pastikan `DI` menerima level 3.3V dari ESP32.

Hubungkan common GND antara ESP32 dan MAX485. Jangan memakai shield sebagai
pengganti signal ground.

Untuk bench pendek, gunakan twisted pair untuk A/B. Pasang terminasi 120 ohm
hanya pada dua ujung fisik bus jika diperlukan oleh topologi test.

### Bench Bring-up

1. Pilih board `ESP32 Dev Module` di Arduino IDE.
2. Pastikan wiring dan level `RO` aman sebelum menyalakan ESP32.
3. Upload sketch `UPAPowerMonitorV1.ino`.
4. Upload filesystem LittleFS dari folder `data/`.
5. Buka Serial Monitor pada `115200`.
6. Jika SSID belum dikonfigurasi, hubungkan ke AP
   `UPA-Config-Power-UPA-PWR-001` tanpa password pada `192.168.4.1`, lalu buka
   `/config` untuk menyimpan WiFi STA.
7. Jalankan command `SHOW`, lalu `POLL`.
8. Buka dashboard lokal dan endpoint `/api/reading`.
9. Bandingkan Vavg, Iavg, Ptot, power factor, frequency, dan EDel dengan
   display meter sesuai profile aktif.

Jika tidak ada response, periksa berurutan:

- A/B tertukar.
- Slave ID, baud, parity, dan stop bit.
- DE/RE kembali LOW setelah transmit.
- Common GND.
- Level tegangan `RO`.
- Terminasi dan panjang kabel.

### Energy Validation

1. Pastikan profile sesuai model meter: PM5330 atau PM5500/PM556x.
2. Firmware aktif membaca register documentation `2700` (wire `2699`)
   sebagai Float32 kWh.
3. Bandingkan hasil dengan EDel pada HMI; HMI dapat menampilkan MWh melalui
   auto-ranging.
4. Workbook Schneider juga menyediakan representasi alternatif `3204` sebagai
   INT64 Wh. Firmware V1 belum memakai format alternatif tersebut.
5. Jika energy gagal dibaca, interpretasikan status berdasarkan pesan Serial:
   `0xE2` timeout, `0x02` illegal data address, dan `0xE3` CRC error.

## Production Board: Waveshare ESP32-S3-ETH

Mapping production berbeda dari bench ESP32 klasik:

- TX: GPIO17
- RX: GPIO18
- DE/RE: auto-direction onboard, tidak memakai GPIO eksternal

Jangan memakai mapping GPIO25/32/33 pada ESP32-S3:

- GPIO25 tidak tersedia pada ESP32-S3.
- GPIO32/33 dapat dipakai internal untuk flash/PSRAM pada varian board tertentu.

Setelah bench test selesai, mapping `Config.h` harus dikembalikan ke mapping
ESP32-S3 production. Jangan membawa konfigurasi bench ke firmware production.
