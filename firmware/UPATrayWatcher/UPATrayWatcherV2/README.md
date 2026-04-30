# UPATrayWatcherV2

Firmware ini membaca DHT22 dan dua sensor VL53L0X untuk memantau tray yang bergerak satu arah dari S1 ke S2. Relay buzzer aktif jika tray berada terlalu lama di S1, S2, atau keduanya.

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

S1 = VL53L0X sensor 1
S2 = VL53L0X sensor 2
```

## Pin Hardware

| Hardware | Pin |
| --- | --- |
| DHT22 data | GPIO25 |
| VL53L0X S1 SDA | GPIO16 |
| VL53L0X S1 SCL | GPIO17 |
| VL53L0X S2 SDA | GPIO21 |
| VL53L0X S2 SCL | GPIO22 |
| Relay buzzer | GPIO33 |
| Relay indikator | GPIO32 |
| Relay lampu 1 | GPIO26 |
| Relay lampu 2 | GPIO27 |

Kedua VL53L0X memakai alamat default `0x29`, tetapi dipasang di bus I2C berbeda. Jadi tidak perlu `XSHUT` atau perubahan address.

## Konfigurasi Utama

Nilai utama ada di `Config.h`.

| Macro | Fungsi |
| --- | --- |
| `ACTIVE_PRESET` | Memilih preset timer aktif |
| `TRAY_DETECT_THRESHOLD_MM` | Batas jarak agar sensor dianggap mendeteksi tray |
| `TRAY_HOLD_MS` | Durasi maksimal tray boleh berada di slot sebelum alarm aktif |
| `TRAY_TRANSFER_GRACE_MS` | Waktu toleransi transfer dari S1 ke S2 setelah S1 lepas |
| `SENSOR_DEBOUNCE_MS` | Waktu minimal sensor harus stabil sebelum dianggap berubah |
| `VL53L0X_READ_INTERVAL_MS` | Interval baca VL53L0X |
| `VL53L0X_MIN_SIGNAL_MM` | Batas bawah sinyal VL53L0X yang dianggap valid |
| `VL53L0X_MAX_SIGNAL_MM` | Batas atas sinyal VL53L0X yang dianggap valid |
| `I2C_WIRE_TIMEOUT_MS` | Timeout transaksi I2C ESP32 |
| `I2C_RECOVERY_THRESHOLD` | Jumlah gagal beruntun sebelum recovery I2C |
| `I2C_RECOVERY_MAX_ATTEMPTS` | Batas percobaan recovery sebelum I2C dianggap dead |
| `DHT_READ_INTERVAL_MS` | Interval baca DHT22 |
| `SIMULATION_MODE` | `1` untuk simulasi serial, `0` untuk sensor asli |
| `SIMULATION_STATUS_INTERVAL_MS` | Interval cetak status otomatis saat simulation mode |
| `WARN_ENABLED_SLOT_S1` | Mengaktifkan atau mematikan warning bertahap untuk slot S1 |
| `WARN_ENABLED_SLOT_S2` | Mengaktifkan atau mematikan warning bertahap untuk slot S2 |
| `WARN_THRESHOLD_1_MS` sampai `WARN_THRESHOLD_5_MS` | Waktu warning 1 sampai 5 beep |
| `WARN_BEEP_ON_MS` | Durasi ON tiap beep warning |
| `WARN_BEEP_OFF_MS` | Jarak OFF antar beep warning |
| `WARN_BEEP_END_GAP_MS` | Jeda akhir setelah warning selesai |
| `POST_BEEP_ON_MS` | Durasi ON beep POST saat alat menyala |
| `POST_BEEP_OFF_MS` | Jarak OFF antar beep POST gagal |
| `POST_GAP_MS` | Jeda setelah POST selesai sebelum loop berjalan |
| `INDICATOR_ENABLED` | Mengaktifkan atau mematikan relay indikator |
| `INDICATOR_ON_MS` | Durasi ON relay indikator |
| `INDICATOR_OFF_MS` | Jeda OFF pattern indikator S1 |
| `INDICATOR_DOUBLE_OFF_MS` | Jeda pendek antar dua kedip indikator S2 |
| `INDICATOR_END_GAP_MS` | Jeda akhir pattern indikator S2 |

Dengan konfigurasi saat ini, `ACTIVE_PRESET` bernilai `2`, sensor dianggap mendeteksi tray jika jarak `< 200 mm`, nilai VL53L0X valid jika `> 5 mm` dan `< 2000 mm`, perubahan sensor harus stabil selama `100 ms`, alarm final aktif setelah tray berada di slot selama `720000 ms` atau 12 menit, dan transfer lambat dari S1 ke S2 masih diterima selama `15000 ms`.

Warning bertahap aktif untuk S2 dan nonaktif untuk S1. Warning akan berbunyi 1 kali di 7 menit, 2 kali di 8 menit, 3 kali di 9 menit, 4 kali di 10 menit, dan 5 kali di 11 menit. Saat 12 menit, alarm final berjalan looping seperti pattern S1, S2, atau all.

Firmware memakai timeout Wire, clear bus, dan re-init VL53L0X jika I2C gagal beruntun. Jika recovery gagal sampai batas maksimum, status serial menampilkan `[I2C DEAD]` dan pembacaan sensor jarak dihentikan sampai alat di-reset atau masalah hardware I2C diperbaiki.

Saat alat menyala, POST membunyikan 1 beep jika kedua VL53L0X berhasil init. Jika salah satu atau kedua VL53L0X gagal init, POST membunyikan 3 beep dan serial menampilkan `POST: FAIL`.

### Preset Timer

Timer hold dan warning dipilih lewat `ACTIVE_PRESET` di `Config.h`.

| Preset | Tujuan | Hold | Warning 1 | Warning 2 | Warning 3 | Warning 4 | Warning 5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `1` | Testing | 1 menit | 10 detik | 20 detik | 30 detik | 40 detik | 50 detik |
| `2` | Produksi | 12 menit | 7 menit | 8 menit | 9 menit | 10 menit | 11 menit |

Untuk mengganti preset, ubah nilai ini lalu upload ulang firmware:

```cpp
#define ACTIVE_PRESET 2
```

Untuk menambah preset baru, tambahkan blok `#elif ACTIVE_PRESET == 3` di `Config.h`, lalu isi `TRAY_HOLD_MS` dan `WARN_THRESHOLD_1_MS` sampai `WARN_THRESHOLD_5_MS`.

## Cara Kerja Slot

Firmware tidak hanya melihat sensor mana yang aktif. Firmware melacak tray sebagai dua slot:

| Slot | Arti |
| --- | --- |
| Slot S1 | Tray yang sedang masuk atau berada di area S1 |
| Slot S2 | Tray yang sudah pindah dari S1 ke S2 |

Timer mengikuti tray, bukan sensor. Jika tray dari S1 pindah ke S2, timer yang dimulai di S1 dilanjutkan di S2.

Sensor memakai debounce. Artinya perubahan ON atau OFF tidak langsung dipakai. Firmware menunggu perubahan itu stabil selama `SENSOR_DEBOUNCE_MS` agar noise pendek tidak menghapus timer tray.

## Alur Deteksi

```text
1. Tidak ada tray

S1: kosong
S2: kosong
Buzzer: OFF


2. Tray 1 masuk S1

S1: Tray 1, timer mulai dari 0
S2: kosong
Buzzer: OFF selama timer < TRAY_HOLD_MS


3. Tray 1 pindah dari S1 ke S2

S1: kosong
S2: Tray 1, timer lanjut dari waktu S1
Buzzer: tergantung total waktu Tray 1


4. Tray 2 masuk S1 saat Tray 1 masih di S2

S1: Tray 2, timer mulai dari 0
S2: Tray 1, timer tetap lanjut
Buzzer: mengikuti slot mana yang timeout


5. Tray keluar dari S2

S2: kosong
Timer Tray 1 selesai
```

## Visualisasi Cara Kerja

### 1. Kondisi Awal

Tidak ada tray yang terdeteksi. Kedua slot kosong dan buzzer mati.

```text
arah tray --->

          S1                          S2
     +----------+                +----------+
     |          |                |          |
-----+  kosong  +----------------+  kosong  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Slot S1: empty
Slot S2: empty
Buzzer : OFF
```

### 2. Tray Masuk S1

Saat sensor S1 berubah dari OFF ke ON, firmware membuat slot S1 terisi dan timer dimulai dari nol.

```text
arah tray --->

          S1                          S2
     +----------+                +----------+
     |  Tray 1  |                |          |
-----+ timer 0s +----------------+  kosong  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S1 OFF -> ON
Slot S1: Tray 1, start time = now
Slot S2: empty
Buzzer : OFF jika timer < TRAY_HOLD_MS
```

Jika Tray 1 terlalu lama di S1:

```text
Slot S1 timer >= TRAY_HOLD_MS

          S1                          S2
     +----------+                +----------+
     |  Tray 1  |                |          |
-----+ TIMEOUT  +----------------+  kosong  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Buzzer: Pattern S1
Pattern: beep, beep, beep, sleep 800ms
```

### 3. Tray Pindah dari S1 ke S2

Saat Tray 1 bergerak ke S2, timer tidak di-reset. Timer dari S1 dipindahkan ke slot S2.

```text
sebelum transfer

          S1                          S2
     +----------+                +----------+
     |  Tray 1  |                |          |
-----+ timer 2s +----------------+  kosong  +-------> OUT
     |          |                |          |
     +----------+                +----------+


saat transfer

          S1                          S2
     +----------+                +----------+
     |          |                |  Tray 1  |
-----+  kosong  +----------------+ timer 2s +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S1 ON -> OFF, S2 sedang ON
Slot S1: empty
Slot S2: Tray 1, start time tetap dari S1
```

Jika total waktu Tray 1 sejak masuk S1 sudah melewati batas:

```text
Slot S2 timer >= TRAY_HOLD_MS

          S1                          S2
     +----------+                +----------+
     |          |                |  Tray 1  |
-----+  kosong  +----------------+ TIMEOUT  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Buzzer: Pattern S2
Pattern: beep-beep, beep-beep, beep-beep, sleep 800ms
```

### 4. Tray Kedua Masuk Saat Tray Pertama di S2

Slot S1 dan S2 bisa aktif bersamaan. Tray 2 mendapat timer baru dari nol, sedangkan timer Tray 1 di S2 tetap lanjut.

```text
arah tray --->

          S1                          S2
     +----------+                +----------+
     |  Tray 2  |                |  Tray 1  |
-----+ timer 0s +----------------+ timer 3s +-------> OUT
     |          |                |          |
     +----------+                +----------+

Slot S1: Tray 2, timer baru
Slot S2: Tray 1, timer lama tetap lanjut
Buzzer : tergantung slot mana yang timeout
```

Kemungkinan alarm pada kondisi dua tray:

```text
Case A: hanya S1 timeout

          S1                          S2
     +----------+                +----------+
     |  Tray 2  |                |  Tray 1  |
-----+ TIMEOUT  +----------------+ timer ok +-------> OUT
     |          |                |          |
     +----------+                +----------+

Buzzer: Pattern S1


Case B: hanya S2 timeout

          S1                          S2
     +----------+                +----------+
     |  Tray 2  |                |  Tray 1  |
-----+ timer ok +----------------+ TIMEOUT  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Buzzer: Pattern S2


Case C: S1 dan S2 timeout

          S1                          S2
     +----------+                +----------+
     |  Tray 2  |                |  Tray 1  |
-----+ TIMEOUT  +----------------+ TIMEOUT  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Buzzer: Pattern all
Pattern: beep-beep-beep, beep-beep-beep, beep-beep-beep, sleep 800ms
```

### 5. Tray Keluar dari S2

Saat sensor S2 berubah dari ON ke OFF, slot S2 dikosongkan dan timer tray selesai.

```text
sebelum keluar

          S1                          S2
     +----------+                +----------+
     |          |                |  Tray 1  |
-----+  kosong  +----------------+ timer 4s +-------> OUT
     |          |                |          |
     +----------+                +----------+


setelah keluar

          S1                          S2
     +----------+                +----------+
     |          |                |          |
-----+  kosong  +----------------+  kosong  +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S2 ON -> OFF
Slot S2: empty
Buzzer : OFF jika tidak ada slot lain yang timeout
```

## State Transition

```text
S1 berubah OFF -> ON
  Slot S1 terisi
  Timer Slot S1 mulai

S1 berubah ON -> OFF dan S2 sedang ON
  Jika Slot S2 masih kosong, Slot S1 dipindah ke Slot S2
  Timer Slot S2 memakai start time dari Slot S1
  Slot S1 dikosongkan

S1 berubah ON -> OFF dan S2 sedang OFF
  Timer Slot S1 disimpan sebagai pending transfer
  Pending transfer berlaku selama TRAY_TRANSFER_GRACE_MS
  Slot S1 dikosongkan

S2 berubah OFF -> ON saat pending transfer masih valid
  Slot S2 terisi
  Timer Slot S2 memakai start time dari pending transfer
  Pending transfer dikosongkan

Pending transfer lewat dari TRAY_TRANSFER_GRACE_MS
  Pending transfer dikosongkan
  Jika S2 ON setelah itu, timer S2 mulai dari sekarang

S1 berubah ON -> OFF dan S2 sedang ON tetapi Slot S2 sudah terisi
  Slot S1 dikosongkan
  Slot S2 tetap berjalan dengan timer sendiri

S1 dan S2 berubah OFF -> ON pada siklus yang sama
  Slot S1 terisi
  Slot S2 terisi
  Kedua timer mulai dari sekarang

S2 berubah OFF -> ON dan Slot S1 kosong
  Slot S2 terisi
  Timer Slot S2 mulai dari sekarang

S2 berubah OFF -> ON dan Slot S1 terisi
  Jika S1 sudah terisi dari siklus sebelumnya, ditunggu sebagai transfer normal dari S1 ke S2

S2 berubah ON -> OFF
  Slot S2 dikosongkan
```

## Penanganan Kasus Khusus

### 1. Sensor Noise atau Kedip-kedip

Sensor bisa membaca OFF sebentar karena getaran, pantulan, atau noise listrik. Tanpa debounce, timer bisa hilang padahal tray masih ada.

```text
tanpa debounce

          S1
     +----------+
-----+  Tray 1  +------
     +----------+

S1 raw: ON -> OFF 20ms -> ON
Akibat lama: timer reset atau slot kosong


dengan debounce

S1 raw   : ON -> OFF 20ms -> ON
S1 stable: ON ----------------

Akibat baru: timer tetap jalan
```

Debounce berlaku untuk S1 dan S2. Perubahan sensor baru diterima jika stabil minimal `SENSOR_DEBOUNCE_MS`.

### 2. Tray Muncul Langsung di S2

Kadang tray bisa muncul di S2 tanpa lewat S1, misalnya ditaruh manual oleh operator atau terjadi kondisi abnormal. Firmware sekarang tetap melacak tray itu agar wafer yang timeout tetap bisa dibuang.

```text
arah tray --->

          S1                          S2
     +----------+                +----------+
     |          |                |  Tray X  |
-----+  kosong  +----------------+ timer 0s +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S2 OFF -> ON, Slot S1 kosong
Slot S2: Tray X, timer mulai dari sekarang
Buzzer : Pattern S2 jika timer >= TRAY_HOLD_MS
```

Jika S1 sudah terisi dari siklus sebelumnya lalu S2 ikut ON, firmware tidak langsung membuat tray baru di S2. Kondisi itu dianggap bagian dari transfer normal S1 ke S2, lalu timer dipindahkan saat S1 benar-benar OFF.

```text
transfer normal

          S1                          S2
     +----------+                +----------+
     |  Tray 1  |                |  Tray 1  |
-----+ timer 2s +----------------+   ON     +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S2 OFF -> ON, Slot S1 masih terisi
Action : tunggu S1 ON -> OFF
Hasil  : timer S1 dipindahkan ke S2
```

### 3. Tray Baru Keluar dari S1 Saat S2 Masih Terisi

Jika Tray A sudah di S2 dan Tray B masuk S1, lalu Tray B keluar lagi dari S1, firmware menghapus Slot S1. Ini disengaja karena Tray B sudah keluar dari alur dan tidak boleh dilanjutkan sebagai tray di S2.

```text
sebelum Tray B keluar

          S1                          S2
     +----------+                +----------+
     |  Tray B  |                |  Tray A  |
-----+ timer 1s +----------------+ timer 4s +-------> OUT
     |          |                |          |
     +----------+                +----------+


setelah Tray B keluar dari S1

          S1                          S2
     +----------+                +----------+
     |          |                |  Tray A  |
-----+  kosong  +----------------+ timer 4s +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S1 ON -> OFF, Slot S2 sudah terisi
Slot S1: dikosongkan
Slot S2: tetap Tray A, timer tidak berubah
```

Dengan cara ini, tray yang sudah timeout dan akan dibuang tidak membuat timer tray lain kacau.

### 4. Power-on Saat S1 dan S2 Sudah Terisi

Jika ESP32 baru menyala dan sensor S1 serta S2 sudah sama-sama mendeteksi tray, firmware menganggap ini sebagai dua slot independen. Slot S1 dan Slot S2 sama-sama mendapat timer baru dari saat firmware mulai membaca sensor.

```text
power-on

          S1                          S2
     +----------+                +----------+
     |  Tray B  |                |  Tray A  |
-----+ timer 0s +----------------+ timer 0s +-------> OUT
     |          |                |          |
     +----------+                +----------+

Event  : S1 OFF -> ON dan S2 OFF -> ON pada siklus yang sama
Slot S1: terisi, timer mulai dari sekarang
Slot S2: terisi, timer mulai dari sekarang
Buzzer : Pattern all jika keduanya timeout
```

Jika setelah itu tray di S1 keluar sementara S2 masih terisi, Slot S1 dikosongkan dan Slot S2 tetap memakai timer sendiri. Firmware tidak memindahkan timer S1 ke S2 karena Slot S2 sudah ditempati tray lain.

## Contoh Dua Tray

```text
waktu 0s
Tray 1 masuk S1
S1 timer = 0s

waktu 2s
Tray 1 pindah ke S2
S2 timer = 2s

waktu 3s
Tray 2 masuk S1
S1 timer = 0s untuk Tray 2
S2 timer = 3s untuk Tray 1

waktu 12m
Tray 1 di S2 timeout jika TRAY_HOLD_MS = 720000
Pattern S2 aktif

waktu 12m 3s
Tray 2 di S1 juga timeout
Pattern all aktif karena S1 dan S2 sama-sama timeout
```

## Pola Buzzer

| Kondisi | Pattern |
| --- | --- |
| Warning 1 | `beep` sekali, lalu berhenti |
| Warning 2 | `beep, beep` sekali, lalu berhenti |
| Warning 3 | `beep, beep, beep` sekali, lalu berhenti |
| Warning 4 | `beep, beep, beep, beep` sekali, lalu berhenti |
| Warning 5 | `beep, beep, beep, beep, beep` sekali, lalu berhenti |
| S1 timeout saja | `beep, beep, beep, sleep 800ms` |
| S2 timeout saja | `beep-beep, beep-beep, beep-beep, sleep 800ms` |
| S1 dan S2 timeout | `beep-beep-beep` diulang 3 grup, lalu `sleep 800ms` |
| Tidak ada timeout | Buzzer mati |

Warning hanya berbunyi satu kali pada setiap threshold. Pattern final akan terus berulang selama kondisi timeout masih ada. Jika tray keluar atau kondisi timeout hilang, buzzer mati.

## Pola Relay Indikator

Relay indikator memakai `PIN_RELAY_INDICATOR` atau GPIO32. Pattern indikator berjalan terpisah dari buzzer.
Relay lampu 1 memakai `PIN_RELAY_LAMP_1` atau GPIO26 dan mengikuti pola timeout S1. Relay lampu 2 memakai `PIN_RELAY_LAMP_2` atau GPIO27 dan mengikuti pola timeout S2.

| Kondisi | Pattern indikator |
| --- | --- |
| Tidak ada tray di S1 dan S2 | Mati |
| Slot S1 terisi saja | Nyala 1 kali, mati 1 kali, ulang |
| Slot S2 terisi | Nyala 2 kali, mati 1 kali, ulang |
| Slot S1 dan S2 terisi | Mengikuti pattern S2 |

S2 memiliki prioritas karena tray di S2 berada lebih dekat ke akhir proses.

## Warning Bertahap

| Waktu sejak tray masuk slot | Pattern |
| --- | --- |
| `WARN_THRESHOLD_1_MS` atau 7 menit | 1 beep |
| `WARN_THRESHOLD_2_MS` atau 8 menit | 2 beep |
| `WARN_THRESHOLD_3_MS` atau 9 menit | 3 beep |
| `WARN_THRESHOLD_4_MS` atau 10 menit | 4 beep |
| `WARN_THRESHOLD_5_MS` atau 11 menit | 5 beep |
| `TRAY_HOLD_MS` atau 12 menit | Alarm final looping |

Threshold warning bisa diubah di `Config.h`. Warning S1 dan S2 juga bisa dimatikan terpisah lewat `WARN_ENABLED_SLOT_S1` dan `WARN_ENABLED_SLOT_S2`.

Saat tray pindah dari S1 ke S2, timer dan status warning yang sudah berbunyi ikut pindah. Jadi warning tidak diulang dari awal setelah transfer. Jika S1 lepas lebih dulu dan S2 baru aktif dalam `TRAY_TRANSFER_GRACE_MS`, timer tetap dilanjutkan di S2.

## Output Serial

Format output serial:

```text
Temp: 22.0*c| Hum: 60.0| distance1: 150 mm| distance2: 42 mm| S1:empty| S2:empty [OFF]
```

Jika sensor error, timeout, atau sinyal di luar batas valid, output akan menampilkan `ERROR`, `TIMEOUT`, atau `NO SIGNAL` pada bagian sensor tersebut.

Bagian akhir output adalah indikator software untuk simulasi atau debug tanpa LED built-in.

| Output | Arti |
| --- | --- |
| `S1:empty` | Slot S1 kosong |
| `S1:3.2s` | Slot S1 terisi dan timer berjalan 3.2 detik |
| `S2:empty` | Slot S2 kosong |
| `S2:5.1s` | Slot S2 terisi dan timer berjalan 5.1 detik |
| `NO SIGNAL` | Nilai VL53L0X di luar batas valid dan dianggap tidak ada objek |
| `[OFF]` | Alarm mati |
| `[S1]` | Alarm pattern S1 aktif |
| `[S2]` | Alarm pattern S2 aktif |
| `[ALL]` | Alarm pattern all aktif |
| `[WARN]` | Warning one-shot sedang berbunyi |
| `[I2C DEAD]` | Recovery I2C gagal sampai batas maksimum |

## Simulation Mode

Aktifkan simulasi dengan mengubah `SIMULATION_MODE` menjadi `1` di `Config.h`.

Input serial bisa berisi sebagian atau semua nilai:

```text
temp:22 hum:60 s1:150 s2:42
```

Ketik `help` di serial monitor untuk menampilkan daftar command simulasi langsung dari firmware.

Output `help`:

```text
Simulation commands:
help
rst
temp:<value>
hum:<value>
s1:<distance_mm>
s2:<distance_mm>
temp:24 hum:58 s1:150 s2:42
s1:150
s1:250
s2:42
s2:250
distance < TRAY_DETECT_THRESHOLD_MM means tray detected
```

Command `rst` akan mencetak `Restarting ESP32`, flush serial, lalu menjalankan `ESP.restart()`.

Contoh input parsial:

```text
s1:150
s2:42
temp:24
hum:58
```

Nilai yang tidak dikirim akan memakai nilai terakhir. Deteksi tray tetap memakai threshold yang sama, yaitu `distance < TRAY_DETECT_THRESHOLD_MM`.

Saat simulation mode aktif, status serial dicetak otomatis setiap `SIMULATION_STATUS_INTERVAL_MS`. Jadi timeout dan perubahan alarm tetap terlihat walaupun tidak ada input serial baru.

## Skenario Simulasi yang Benar

Gunakan nilai jarak di atas threshold untuk kondisi kosong. Dengan konfigurasi saat ini, `400` berarti tidak ada tray dan `40` berarti ada tray.

### 1. Satu Tray Normal Tanpa Timeout

Skenario ini menggambarkan tray masuk dari S1, sempat menyentuh S1 dan S2 bersamaan, pindah ke S2, lalu keluar.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | `S1:empty`, `S2:empty`, `[OFF]` |
| 2 | `s1:40 s2:400` | 2 detik | Slot S1 mulai, `[OFF]` |
| 3 | `s1:40 s2:40` | 1 detik | Masih dianggap transfer, slot S1 tetap aktif |
| 4 | `s1:400 s2:40` | 1 detik | Timer S1 pindah ke S2, `[OFF]` jika belum timeout |
| 5 | `s1:400 s2:400` | 1 detik | Slot S2 kosong, `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:40 s2:400
s1:40 s2:40
s1:400 s2:40
s1:400 s2:400
```

### 2. Timeout di S1

Skenario ini memastikan pattern S1 aktif ketika tray terlalu lama berhenti di S1.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | Kondisi awal kosong, `[OFF]` |
| 2 | `s1:40 s2:400` | Lebih dari `TRAY_HOLD_MS` | Slot S1 timeout, `[S1]` |
| 3 | `s1:400 s2:400` | 1 detik | Slot S1 kosong, alarm mati `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:40 s2:400
tunggu lebih dari 12 menit
s1:400 s2:400
```

### 3. Timeout di S2

Skenario ini memastikan timer tray lanjut dari S1 ke S2. Jika total waktu sejak tray masuk S1 melewati `TRAY_HOLD_MS`, alarm S2 aktif.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | Kondisi awal kosong, `[OFF]` |
| 2 | `s1:40 s2:400` | 10 detik | Slot S1 berjalan 10 detik, `[OFF]` jika warning S1 nonaktif |
| 3 | `s1:40 s2:40` | 1 detik | Transfer overlap, slot S1 tetap aktif |
| 4 | `s1:400 s2:40` | Sampai total waktu lebih dari `TRAY_HOLD_MS` | Timer pindah ke S2, lalu `[S2]` saat timeout |
| 5 | `s1:400 s2:400` | 1 detik | Slot S2 kosong, `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:40 s2:400
tunggu 10 detik
s1:40 s2:40
tunggu 1 detik
s1:400 s2:40
tunggu sampai [S2]
s1:400 s2:400
```

Untuk simulasi transfer lambat tanpa overlap:

```text
s1:400 s2:400
s1:40 s2:400
tunggu 10 detik
s1:400 s2:400
tunggu kurang dari 15 detik
s1:400 s2:40
tunggu sampai [S2]
s1:400 s2:400
```

Pada urutan ini, timer S2 tetap melanjutkan timer dari S1 karena S2 aktif sebelum `TRAY_TRANSFER_GRACE_MS` habis. Jika jeda setelah `s1:400 s2:400` lebih dari 15 detik, pending transfer dibatalkan dan S2 mulai timer baru dari nol.

### 4. Dua Tray Berurutan

Skenario ini memastikan tray pertama bisa lanjut di S2, sementara tray kedua mulai timer baru di S1.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | Kondisi awal kosong, `[OFF]` |
| 2 | `s1:40 s2:400` | 2 detik | Tray A masuk S1 |
| 3 | `s1:40 s2:40` | 1 detik | Tray A overlap S1 dan S2 |
| 4 | `s1:400 s2:40` | 1 detik | Tray A pindah ke S2 |
| 5 | `s1:40 s2:40` | 2 detik | Tray B masuk S1, Tray A tetap di S2 |
| 6 | Biarkan tanpa input | Sampai total Tray A lebih dari `TRAY_HOLD_MS` | Alarm `[S2]` jika hanya Tray A timeout |
| 7 | Biarkan tanpa input | Sampai Tray B juga lebih dari `TRAY_HOLD_MS` | Alarm `[ALL]` |
| 8 | `s1:400 s2:400` | 1 detik | Semua slot kosong, `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:40 s2:400
tunggu 2 detik
s1:40 s2:40
tunggu 1 detik
s1:400 s2:40
tunggu 1 detik
s1:40 s2:40
tunggu sampai [S2]
tunggu sampai [ALL]
s1:400 s2:400
```

### 5. Tray Langsung Muncul di S2

Skenario ini untuk kondisi abnormal saat tray muncul di S2 tanpa melewati S1.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | Kondisi awal kosong, `[OFF]` |
| 2 | `s1:400 s2:40` | Lebih dari `TRAY_HOLD_MS` | Slot S2 mulai dari nol lalu timeout, `[S2]` |
| 3 | `s1:400 s2:400` | 1 detik | Slot S2 kosong, `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:400 s2:40
tunggu lebih dari 12 menit
s1:400 s2:400
```

### 6. Tray Keluar dari S1 Saat S2 Masih Terisi

Skenario ini memastikan tray di S1 yang batal lanjut tidak mengganggu tray yang sedang berada di S2.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | Kondisi awal kosong, `[OFF]` |
| 2 | `s1:40 s2:400` | 2 detik | Tray A masuk S1 |
| 3 | `s1:40 s2:40` | 1 detik | Tray A overlap |
| 4 | `s1:400 s2:40` | 1 detik | Tray A pindah ke S2 |
| 5 | `s1:40 s2:40` | 1 detik | Tray B masuk S1, Tray A tetap di S2 |
| 6 | `s1:400 s2:40` | 1 detik | Tray B keluar dari S1, Slot S1 kosong, Slot S2 tetap lanjut |
| 7 | `s1:400 s2:400` | 1 detik | Tray A keluar dari S2, `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:40 s2:400
tunggu 2 detik
s1:40 s2:40
tunggu 1 detik
s1:400 s2:40
tunggu 1 detik
s1:40 s2:40
tunggu 1 detik
s1:400 s2:40
s1:400 s2:400
```

### 7. Boot atau Start Simulasi dengan S1 dan S2 Sudah Terisi

Skenario ini memastikan ketika S1 dan S2 aktif bersamaan dari awal, keduanya mendapat slot dan timer masing-masing.

| Step | Input Serial | Tunggu | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| 1 | `s1:400 s2:400` | 1 detik | Kondisi awal kosong, `[OFF]` |
| 2 | `s1:40 s2:40` | 1 detik | Slot S1 dan Slot S2 sama-sama mulai dari nol |
| 3 | Biarkan tanpa input | Lebih dari `TRAY_HOLD_MS` | Kedua slot timeout, `[ALL]` |
| 4 | `s1:400 s2:40` | 1 detik | Slot S1 kosong, Slot S2 tetap berjalan |
| 5 | `s1:400 s2:400` | 1 detik | Slot S2 kosong, `[OFF]` |

Urutan command:

```text
s1:400 s2:400
s1:40 s2:40
tunggu lebih dari 12 menit
s1:400 s2:40
s1:400 s2:400
```

Catatan: debounce sensor tidak disimulasikan. Di simulation mode, perubahan `s1` dan `s2` diterapkan langsung agar pengujian serial lebih cepat.

Contoh simulasi tanpa hardware:

```text
input : s1:150 temp:24 hum:58
output: Temp: 24.0*c| Hum: 58.0| distance1: 150 mm| distance2: ERROR| S1:0.0s| S2:empty [OFF]

tunggu sampai timeout
output: Temp: 24.0*c| Hum: 58.0| distance1: 150 mm| distance2: ERROR| S1:720.0s| S2:empty [S1]

input : s2:42
output: Temp: 24.0*c| Hum: 58.0| distance1: 150 mm| distance2: 42 mm| S1:720.2s| S2:empty [S1]

input : s1:250
output: Temp: 24.0*c| Hum: 58.0| distance1: 250 mm| distance2: 42 mm| S1:empty| S2:720.4s [S2]
```
