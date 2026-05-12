# Add Serial Debug for Reset History

## 1. `UPATrayWatcherV2.ino:108` — setup log

Insert after `bootCount++;` (both `#if` and `#else` branches):

```cpp
bootCount++;
Serial.printf("[RH] setup: bootCount=%lu reason=%u uptime=%lu\n", bootCount, lastResetReason, lastCleanUptimeSec);
resetHistoryAddRecord(lastResetReason, lastCleanUptimeSec);
```

## 2. `ConfigManager.ino:130` — resetHistoryAddRecord entry

After `void resetHistoryAddRecord(uint8_t reason, uint32_t uptimeSec) {`:

```cpp
  Serial.printf("[RH] addRecord: boot=%lu uptime=%lu reason=%u\n", bootCount, uptimeSec, reason);
```

## 3. `ConfigManager.ino:134-138` — file read result

Replace:

```cpp
  if (file) {
    deserializeJson(doc, file);
    file.close();
  }
```

With:

```cpp
  if (file) {
    Serial.printf("[RH] file exists, size=%u\n", file.size());
    deserializeJson(doc, file);
    file.close();
  } else {
    Serial.println("[RH] file not found, starting fresh");
  }
```

## 4. `ConfigManager.ino:148` — records count before write

Insert before `file = LittleFS.open(RESET_HISTORY_FILE, "w");`:

```cpp
  Serial.printf("[RH] saving %u records\n", records.size());
```

## 5. `ConfigManager.ino:154-158` — write result

Replace:

```cpp
  if (file) {
    serializeJson(doc, file);
    file.close();
  }
```

With:

```cpp
  if (file) {
    serializeJson(doc, file);
    file.close();
    Serial.println("[RH] write OK");
  } else {
    Serial.println("[RH] write FAILED");
  }
```

## 6. `ConfigManager.ino:161-169` — getJson log

Replace:

```cpp
  if (file) {
    output = file.readString();
    file.close();
  } else {
    output = "{\"r\":[]}";
  }
```

With:

```cpp
  if (file) {
    output = file.readString();
    Serial.printf("[RH] getJson: %u bytes\n", output.length());
    file.close();
  } else {
    output = "{\"r\":[]}";
    Serial.println("[RH] getJson: file not found");
  }
```
