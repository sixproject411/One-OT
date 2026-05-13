static uint8_t detectRouterChannel() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(STATION_SSID, STATION_PASSWORD);
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    attempts++;
  }
  uint8_t ch = WiFi.channel();
  if (ch == 0) ch = MESH_CHANNEL;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  delay(100);
  Serial.printf("[BRIDGE] Router channel: %u\n", ch);
  return ch;
}

void handleReceive(uint32_t from, const String &msg) {
  Serial.printf("MESH_RX from %u (%uB): %s\n", from, msg.length(), msg.c_str());

  if (!canEnqueue()) {
    Serial.printf("FB skip: init=%d ready=%d wifi=%s q=%u\n",
                  fbInitialized, app.ready(),
                  WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
                  aClient.taskCount());
    return;
  }

  String json = msg.substring(0, msg.length() - 1);
  json += ",\"ts\":{\".sv\":\"timestamp\"}";
  json += "}";

  String deviceId = String(from);
  FirebaseJson fJson(msg);
  FirebaseJsonData fData;
  if (fJson.get(fData, "did") && fData.success) {
    String did = fData.to<String>();
    if (did.length() > 0) deviceId = did;
  }

  int alarmValue = 0;
  int64_t slot1Timer = 0;
  int64_t slot2Timer = 0;
  float temperature = NAN;
  float humidity = NAN;

  if (fJson.get(fData, "al") && fData.success) {
    alarmValue = fData.to<int>();
  }

  if (fJson.get(fData, "s1t") && fData.success) {
    slot1Timer = fData.to<int64_t>();
  }

  if (fJson.get(fData, "s2t") && fData.success) {
    slot2Timer = fData.to<int64_t>();
  }

  if (fJson.get(fData, "t") && fData.success) {
    temperature = fData.to<float>();
  }

  if (fJson.get(fData, "h") && fData.success) {
    humidity = fData.to<float>();
  }

  DeviceAlarmState *alarmState = getOrCreateDeviceAlarmState(deviceId);
  if (alarmState != nullptr && alarmValue >= 1 && alarmValue <= 3 && alarmState->lastAlarm != static_cast<uint8_t>(alarmValue)) {
    createAlarmHistoryEntry(deviceId, static_cast<uint8_t>(alarmValue), slot1Timer, slot2Timer, temperature, humidity);
  }

  if (alarmState != nullptr) {
    alarmState->lastAlarm = static_cast<uint8_t>(alarmValue);
  }

  String path = String("/projects/UPATrayWatcher/devices/") + deviceId + "/status";
  Database.set<object_t>(aClient, path, object_t(json), fbResult);
  Serial.printf("FB set %s OK\n", path.c_str());
}
