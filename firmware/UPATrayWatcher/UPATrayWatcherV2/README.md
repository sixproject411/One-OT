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
| VL53L0X S1 SDA | GPIO21 |
| VL53L0X S1 SCL | GPIO22 |
| VL53L0X S2 SDA | GPIO16 |
| VL53L0X S2 SCL | GPIO17 |
| Relay buzzer | GPIO33 |
| Relay spare | GPIO32 |

Kedua VL53L0X memakai alamat default `0x29`, tetapi dipasang di bus I2C berbeda. Jadi tidak perlu `XSHUT` atau perubahan address.

## Konfigurasi Utama

Nilai utama ada di `Config.h`.

| Macro | Fungsi |
| --- | --- |
| `TRAY_DETECT_THRESHOLD_MM` | Batas jarak agar sensor dianggap mendeteksi tray |
| `TRAY_HOLD_MS` | Durasi maksimal tray boleh berada di slot sebelum alarm aktif |
| `VL53L0X_READ_INTERVAL_MS` | Interval baca VL53L0X |
| `DHT_READ_INTERVAL_MS` | Interval baca DHT22 |
| `SIMULATION_MODE` | `1` untuk simulasi serial, `0` untuk sensor asli |

Dengan konfigurasi saat ini, sensor dianggap mendeteksi tray jika jarak `< 200 mm`, dan alarm aktif setelah tray berada di slot selama `5000 ms`.

## Cara Kerja Slot

Firmware tidak hanya melihat sensor mana yang aktif. Firmware melacak tray sebagai dua slot:

| Slot | Arti |
| --- | --- |
| Slot S1 | Tray yang sedang masuk atau berada di area S1 |
| Slot S2 | Tray yang sudah pindah dari S1 ke S2 |

Timer mengikuti tray, bukan sensor. Jika tray dari S1 pindah ke S2, timer yang dimulai di S1 dilanjutkan di S2.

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
  Slot S1 dipindah ke Slot S2
  Timer Slot S2 memakai start time dari Slot S1
  Slot S1 dikosongkan

S1 berubah ON -> OFF dan S2 sedang OFF
  Slot S1 dikosongkan

S2 berubah ON -> OFF
  Slot S2 dikosongkan
```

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

waktu 5s
Tray 1 di S2 sudah 5s total sejak S1
Pattern S2 aktif jika TRAY_HOLD_MS = 5000

waktu 8s
Tray 2 di S1 juga timeout
Pattern all aktif karena S1 dan S2 sama-sama timeout
```

## Pola Buzzer

| Kondisi | Pattern |
| --- | --- |
| S1 timeout saja | `beep, beep, beep, sleep 800ms` |
| S2 timeout saja | `beep-beep, beep-beep, beep-beep, sleep 800ms` |
| S1 dan S2 timeout | `beep-beep-beep` diulang 3 grup, lalu `sleep 800ms` |
| Tidak ada timeout | Buzzer mati |

Pattern akan terus berulang selama kondisi timeout masih ada. Jika tray keluar atau kondisi timeout hilang, buzzer mati.

## Output Serial

Format output serial:

```text
Temp: 22.0*c| Hum: 60.0| distance1: 150 mm| distance2: 42 mm
```

Jika sensor error atau timeout, output akan menampilkan `ERROR` atau `TIMEOUT` pada bagian sensor tersebut.

## Simulation Mode

Aktifkan simulasi dengan mengubah `SIMULATION_MODE` menjadi `1` di `Config.h`.

Input serial bisa berisi sebagian atau semua nilai:

```text
temp:22 hum:60 s1:150 s2:42
```

Contoh input parsial:

```text
s1:150
s2:42
temp:24
hum:58
```

Nilai yang tidak dikirim akan memakai nilai terakhir. Deteksi tray tetap memakai threshold yang sama, yaitu `distance < TRAY_DETECT_THRESHOLD_MM`.
