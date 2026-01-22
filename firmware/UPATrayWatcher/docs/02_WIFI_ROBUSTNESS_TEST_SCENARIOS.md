# WiFi Robustness Test Scenarios

Dokumen ini berisi skenario pengujian menyeluruh untuk menilai robustness WiFi + Firebase pada perangkat UPATrayWatcher.

## Normal Operations

### 1. Normal boot, WiFi tersedia
**Steps:**
- Power on device
- WiFi AP sudah aktif dengan credentials tersimpan
- Tunggu boot selesai

**Expected Result:**
- Device langsung connect ke WiFi
- Serial log: `WiFi: Connected | <IP>`
- Firebase: `Firebase: Initialized`
- Status sync dimulai ke `/projects/UPATrayWatcher/devices/device_001/status`
- Tidak masuk config portal

**Pass Criteria:**
- [ ] Connect time < 10 detik
- [ ] Firebase sync sukses
- [ ] No portal AP active

---

### 2. Boot saat WiFi mati
**Steps:**
- Matikan WiFi AP/router
- Power on device
- Tunggu hingga portal timeout (120 detik)

**Expected Result:**
- Serial log: `WiFi: Config Portal Active`
- AP dengan SSID `TrayWatcher` muncul
- Captive portal accessible di `192.168.4.1`
- Firebase tidak sync (`wifiConnected = false`)

**Pass Criteria:**
- [ ] Portal aktif dalam < 20 detik
- [ ] AP SSID sesuai `TrayWatcher`
- [ ] Portal timeout setelah 120 detik
- [ ] No crash/reboot loop

---

## Disconnect & Reconnect

### 3. WiFi mati setelah perangkat terkoneksi
**Steps:**
- Device sudah connect + Firebase sync normal
- Matikan WiFi AP/router
- Tunggu 10 detik

**Expected Result:**
- Serial log: `WiFi: Disconnected`
- `wifiConnected = false`
- Firebase sync berhenti (`syncFirebase()` return early)
- Reconnect attempt dimulai setiap 30 detik
- No portal yang aktif (karena sudah ada credentials)

**Pass Criteria:**
- [ ] Disconnect terdeteksi < 10 detik
- [ ] Firebase sync stop
- [ ] Reconnect attempt dimulai
- [ ] Device tidak restart

---

### 4. WiFi hidup kembali (AP yang sama)
**Steps:**
- Lanjutan dari skenario #3
- Nyalakan WiFi AP/router kembali
- Tunggu hingga device reconnect

**Expected Result:**
- Serial log: `WiFi: Reconnected | <IP>`
- `wifiConnected = true`
- Firebase sync kembali berjalan
- `wifiConfigMode = false` (jika sudah diperbaiki)
- No portal active

**Pass Criteria:**
- [ ] Auto-reconnect sukses < 60 detik
- [ ] Firebase sync resume
- [ ] No manual intervention needed
- [ ] Alarm tetap berfungsi selama offline

---

### 5. WiFi hidup kembali tapi SSID berubah / password salah
**Steps:**
- Device tersimpan credentials AP "HomeWiFi"
- Ganti SSID router menjadi "HomeWiFi_New"
- Power on device atau tunggu reconnect

**Expected Result:**
- Reconnect gagal terus-menerus
- Setelah beberapa kali retry (atau timeout tertentu), portal aktif
- User bisa scan dan pilih SSID baru
- Credentials baru disimpan

**Pass Criteria:**
- [ ] Portal eventually aktif
- [ ] Scan list muncul di portal
- [ ] Save credentials baru sukses
- [ ] Device restart dan connect ke SSID baru

---

### 6. Portal timeout
**Steps:**
- Boot device tanpa WiFi tersimpan
- Portal aktif otomatis
- Jangan konfigurasi apapun
- Tunggu 120 detik (config portal timeout)

**Expected Result:**
- Portal berhenti setelah timeout
- Serial log: timeout message
- `autoConnect()` return false
- Device lanjut eksekusi atau retry logic

**Pass Criteria:**
- [ ] Timeout tepat 120 detik
- [ ] Portal stop otomatis
- [ ] Device tidak hang
- [ ] Retry/fallback logic berjalan

---

### 7. Router reboot cepat (1–2 menit)
**Steps:**
- Device connected normal
- Restart router (simulasi mati 1–2 menit)
- Tunggu router boot kembali
- Monitor device reconnect

**Expected Result:**
- Device detect disconnect
- Reconnect attempts selama router offline
- Auto-reconnect sukses setelah router online
- Firebase sync resume tanpa data loss

**Pass Criteria:**
- [ ] Reconnect < 2 menit setelah router online
- [ ] No portal activation
- [ ] Alarm tetap log secara lokal (jika ada buffer)
- [ ] Firebase sync lanjut dari terakhir

---

### 8. WiFi kualitas lemah (RSSI rendah)
**Steps:**
- Posisikan device jauh dari AP (RSSI < -80 dBm)
- Atau gunakan RF attenuator
- Monitor koneksi selama 10 menit

**Expected Result:**
- WiFi tetap connected meski RSSI rendah
- Possible intermittent disconnect
- Auto-reconnect tanpa masuk portal
- Firebase sync retry on error

**Pass Criteria:**
- [ ] No portal activation pada disconnect singkat
- [ ] RSSI dilaporkan di Firebase status
- [ ] Device tidak crash pada weak signal
- [ ] Reconnect berhasil saat signal membaik

---

## Firebase & Auth

### 9. Firebase token expired / auth fail saat WiFi normal
**Steps:**
- Device connected WiFi
- Simulasi Firebase auth error (ganti password di console atau tunggu expire)
- Monitor Firebase errors

**Expected Result:**
- WiFi tetap connected
- Firebase error log: auth failed / token expired
- `app.ready()` return false
- Sync tidak berjalan tapi WiFi tetap monitor
- Firebase auto-retry auth di loop

**Pass Criteria:**
- [ ] WiFi tidak disconnect
- [ ] Error log muncul di serial
- [ ] Device tidak crash
- [ ] Auth retry berjalan otomatis

---

### 10. Factory reset WiFi credentials
**Steps:**
- Device connected normal
- Call `wm.resetSettings()` (via serial command atau button)
- Device restart

**Expected Result:**
- Credentials terhapus dari NVS
- Boot ulang langsung masuk portal
- Scan list muncul
- User bisa input credentials baru

**Pass Criteria:**
- [ ] Reset sukses hapus credentials
- [ ] Portal aktif otomatis
- [ ] Re-config sukses
- [ ] Device connect ke AP baru

---

## Edge Cases

### 11. WiFi credentials hilang (NVS erase)
**Steps:**
- Erase NVS via esptool atau flash ulang
- Boot device

**Expected Result:**
- Tidak ada stored credentials
- Langsung masuk portal tanpa long retry
- Fast failover ke config mode

**Pass Criteria:**
- [ ] Portal aktif < 20 detik
- [ ] No hang pada check credentials
- [ ] Config baru bisa disimpan

---

### 12. WiFi AP ada tapi internet putus
**Steps:**
- Device connected ke WiFi
- Putus koneksi internet di router (WAN down)
- Monitor Firebase sync

**Expected Result:**
- `WiFi.status() = WL_CONNECTED`
- `wifiConnected = true`
- Firebase request timeout/fail
- Error log Firebase: connection error
- WiFi tidak disconnect

**Pass Criteria:**
- [ ] WiFi tetap connected
- [ ] Firebase error handled gracefully
- [ ] Device tetap responsive
- [ ] Sync retry saat internet kembali

---

### 13. WiFi flapping (on/off cepat)
**Steps:**
- Simulasi WiFi mati 5 detik, hidup 10 detik, ulangi 5x
- Monitor reconnect behavior

**Expected Result:**
- Device detect setiap disconnect/reconnect
- Reconnect attempts pada setiap cycle
- Portal TIDAK aktif terus-menerus
- Firebase sync pause/resume sesuai status

**Pass Criteria:**
- [ ] Reconnect sukses tiap cycle
- [ ] Portal tidak trigger pada flapping
- [ ] No memory leak atau crash
- [ ] Firebase sync eventually stable

---

### 14. SSID tersembunyi (hidden)
**Steps:**
- Set router SSID hidden
- Boot device atau reset credentials
- Portal aktif

**Expected Result:**
- Scan list kosong atau tidak muncul SSID
- User bisa manual input SSID + password
- Connect sukses setelah save
- Device remember hidden SSID

**Pass Criteria:**
- [ ] Manual input tersedia di portal
- [ ] Connect sukses ke hidden SSID
- [ ] Reconnect otomatis work di hidden SSID
- [ ] No portal loop

---

### 15. Ganti SSID ke AP baru
**Steps:**
- Device connected ke "WiFi_A"
- User ingin ganti ke "WiFi_B"
- Trigger portal manual atau reset settings
- Pilih WiFi_B dari scan list

**Expected Result:**
- Portal muncul dengan scan list
- WiFi_B muncul di list
- Input password WiFi_B
- Save sukses, device restart
- Connect ke WiFi_B

**Pass Criteria:**
- [ ] Portal accessible
- [ ] Scan list update
- [ ] Credentials baru disimpan
- [ ] Connect ke AP baru sukses

---

### 16. Portal config dilakukan, tapi user klik Exit
**Steps:**
- Portal aktif
- User akses portal web
- Klik tombol "Exit" tanpa konfigurasi

**Expected Result:**
- `autoConnect()` return false
- Portal berhenti
- Device execute fallback logic (retry/restart)

**Pass Criteria:**
- [ ] Portal exit clean
- [ ] No hang
- [ ] Fallback logic triggered
- [ ] User bisa re-trigger portal

---

### 17. Portal aktif, user tidak konfigurasi
**Steps:**
- Portal aktif otomatis
- User tidak akses portal sama sekali
- Tunggu timeout (120 detik)

**Expected Result:**
- Portal timeout otomatis
- `autoConnect()` return false
- Device retry atau fallback

**Pass Criteria:**
- [ ] Timeout at 120 detik
- [ ] Portal stop clean
- [ ] Retry logic berjalan
- [ ] No resource leak

---

### 18. Power cycle saat portal aktif
**Steps:**
- Portal sedang aktif
- Hard reset device (power off/on)
- Monitor boot behavior

**Expected Result:**
- Boot ulang fresh
- Jika belum ada credentials: portal aktif lagi
- Jika sudah ada credentials: auto-connect

**Pass Criteria:**
- [ ] Boot clean tanpa corrupt state
- [ ] Config portal state reset
- [ ] Normal operation resume
- [ ] No boot loop

---

## Network Issues

### 19. IP conflict / DHCP fail
**Steps:**
- Set static IP di device lain dengan IP yang sama
- Device request DHCP
- Monitor connection

**Expected Result:**
- DHCP assign gagal atau IP conflict
- WiFi connect bisa gagal
- Portal atau retry triggered
- Error log muncul

**Pass Criteria:**
- [ ] Error detected dan logged
- [ ] Device tidak crash
- [ ] Retry atau portal triggered
- [ ] Resolve setelah conflict dihapus

---

### 20. WiFi dengan captive portal (hotel/guest)
**Steps:**
- Connect device ke WiFi publik yang butuh login web
- Monitor connection status

**Expected Result:**
- WiFi status: connected
- Internet tidak accessible
- Firebase fail (timeout/connection error)
- Device tetap berjalan

**Pass Criteria:**
- [ ] WiFi connected tapi Firebase fail
- [ ] Error handled gracefully
- [ ] Device tidak loop retry agresif
- [ ] Manual intervention possible

---

## Time & Authentication

### 21. Time sync gagal (NTP)
**Steps:**
- Block NTP server di firewall
- Device boot atau reconnect
- Monitor Firebase auth

**Expected Result:**
- NTP request timeout
- System time tidak sync
- Firebase auth bisa gagal (token timestamp invalid)
- Error log muncul

**Pass Criteria:**
- [ ] NTP fail handled
- [ ] Firebase error logged
- [ ] Device retry NTP
- [ ] Auth eventually succeed saat NTP ok

---

## Firebase Limits

### 22. Firebase rate limit / quota exceeded
**Steps:**
- Simulasi high frequency sync (ubah interval jadi 1 detik)
- Atau tunggu Firebase quota exceeded
- Monitor Firebase responses

**Expected Result:**
- Firebase error: rate limit / quota
- WiFi tetap stable
- Sync retry dengan backoff
- Device tidak crash

**Pass Criteria:**
- [ ] Error code detected
- [ ] WiFi tidak affected
- [ ] Retry dengan delay
- [ ] Device operational

---

## FreeRTOS & Performance

### 23. High task load (FreeRTOS loop delay besar)
**Steps:**
- Simulasi heavy processing di loop() (delay besar atau CPU intensive)
- Monitor portal responsiveness
- Monitor `wm.process()` call frequency

**Expected Result:**
- Portal tetap responsive (cukup `wm.process()` calls)
- WiFi task tidak starved
- Firebase sync tetap berjalan
- Task watchdog tidak trigger

**Pass Criteria:**
- [ ] Portal web accessible
- [ ] wm.process() called minimal 10x/detik
- [ ] Firebase sync tidak skip
- [ ] No watchdog reset

---

### 24. Device in config portal + WiFi returns
**Steps:**
- WiFi mati, portal aktif
- Saat portal masih aktif, WiFi hidup kembali dengan credentials lama
- Monitor auto-reconnect

**Expected Result:**
- Device detect WiFi tersedia
- Auto-connect ke WiFi (jika credentials ada)
- Portal berhenti otomatis
- `wifiConfigMode = false`
- Firebase sync resume

**Pass Criteria:**
- [ ] Auto-connect sukses meski portal aktif
- [ ] Portal stop otomatis
- [ ] wifiConfigMode reset
- [ ] Firebase sync immediate

---

## Test Execution Checklist

### Pre-Test Setup
- [ ] Flash firmware ke device
- [ ] Serial monitor connected (115200 baud)
- [ ] Firebase project ready
- [ ] WiFi AP/router accessible
- [ ] Test tools ready (power supply, timer, RSSI meter)

### During Test
- [ ] Record serial logs
- [ ] Timestamp setiap event
- [ ] Screenshot portal jika perlu
- [ ] Monitor Firebase console
- [ ] Note any unexpected behavior

### Post-Test
- [ ] Analyze logs
- [ ] Compare dengan expected result
- [ ] Document failures
- [ ] Create bug report jika ada issue
- [ ] Update firmware jika perlu

---

## Current Known Issues (Pre-Fix)

1. **wifiConfigMode lock**: Saat portal pernah aktif, flag tidak reset → reconnect logic tidak jalan
2. **No watchdog restart**: Device bisa offline selamanya tanpa auto-restart
3. **Reconnect hanya polling**: Tidak ada WiFi event handler untuk fast response
4. **Firebase init sekali**: Tidak ada re-init logic jika connection error berkepanjangan

---

## Recommended Fixes Priority

### High Priority
- [ ] Reset `wifiConfigMode` saat WiFi reconnected
- [ ] Add watchdog auto-restart setelah offline > 10 menit

### Medium Priority
- [ ] Implement WiFi event handler untuk fast disconnect detection
- [ ] Add Firebase connection health check + re-init

### Low Priority
- [ ] Exponential backoff untuk reconnect retry
- [ ] Local buffering untuk Firebase data saat offline
- [ ] OTA update mechanism untuk remote fix

---

## Success Metrics

Device dianggap "robust" jika:
- [ ] 90% skenario PASS
- [ ] No crash pada semua skenario
- [ ] Auto-recovery < 5 menit pada semua disconnect scenario
- [ ] Firebase sync resume tanpa data loss
- [ ] User intervention hanya perlu pada config change (SSID/password baru)
