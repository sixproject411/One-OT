static int bufferedRR = 0;
static bool hasBufferedRR = false;
static unsigned long bufferedHoldMs = 0;
static bool hasBufferedHoldMs = false;
static unsigned long bufferedWarn[5] = { 0 };
static bool hasBufferedWarn = false;
static unsigned long bufferedSendIvl = 0;
static bool hasBufferedSendIvl = false;
static unsigned long bufferedDhtIvl = 0;
static bool hasBufferedDhtIvl = false;
static unsigned long bufferedDetThr = 0;
static bool hasBufferedDetThr = false;
static unsigned long bufferedDebMs = 0;
static bool hasBufferedDebMs = false;

static uint8_t detectRouterChannel() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(stationSsid.c_str(), stationPassword.c_str());
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    attempts++;
  }
  uint8_t ch = WiFi.channel();
  if (ch == 0) ch = meshChannel;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  delay(100);
  Serial.printf("[BRIDGE] Router channel: %u\n", ch);
  return ch;
}

void handleReceive(uint32_t from, const String &msg) {
  Serial.printf("MESH_RX from %u (%uB): %s\n", from, msg.length(), msg.c_str());

  FirebaseJson fJson(msg);
  FirebaseJsonData fData;
  String messageType = "";
  bool hasType = fJson.get(fData, "type") && fData.success;
  if (hasType) {
    messageType = fData.to<String>();
  }

  String deviceId = String(from);
  if (fJson.get(fData, "did") && fData.success) {
    String did = fData.to<String>();
    if (did.length() > 0) deviceId = did;
  } else if (fJson.get(fData, "deviceId") && fData.success) {
    String namedDeviceId = fData.to<String>();
    if (namedDeviceId.length() > 0) deviceId = namedDeviceId;
  }

  DeviceEntry *device = getOrCreateDevice(deviceId, from);
  if (device == nullptr) {
    return;
  }

  if (hasType && messageType == "ack") {
    if (!device->pendingActive) {
      return;
    }

    if (!(fJson.get(fData, "msgId") && fData.success)) {
      return;
    }

    String msgId = fData.to<String>();
    if (msgId != device->pendingMsgId) {
      return;
    }

    device->lastAckedRequestedAt = device->pendingRequestedAt;
    if (canEnqueue()) {
      Database.set<number_t>(aClient, getDeviceControlAckedAtPath(device->deviceId), number_t(device->lastAckedRequestedAt), fbResult);
    }
    clearPendingControl(device);
    Serial.printf("CFG ack %s req=%llu\n", device->deviceId.c_str(), device->lastAckedRequestedAt);
    return;
  }

  if (fJson.get(fData, "rr") && fData.success) {
    bufferedRR = fData.to<int>();
    hasBufferedRR = true;
  }
  if (fJson.get(fData, "holdMs") && fData.success) {
    bufferedHoldMs = fData.to<int>();
    hasBufferedHoldMs = true;
  }
  if (fJson.get(fData, "w1") && fData.success) {
    bufferedWarn[0] = fData.to<int>();
    hasBufferedWarn = true;
  }
  if (fJson.get(fData, "w2") && fData.success) {
    bufferedWarn[1] = fData.to<int>();
  }
  if (fJson.get(fData, "w3") && fData.success) {
    bufferedWarn[2] = fData.to<int>();
  }
  if (fJson.get(fData, "w4") && fData.success) {
    bufferedWarn[3] = fData.to<int>();
  }
  if (fJson.get(fData, "w5") && fData.success) {
    bufferedWarn[4] = fData.to<int>();
  }
  if (fJson.get(fData, "sendIvl") && fData.success) {
    bufferedSendIvl = fData.to<int>();
    hasBufferedSendIvl = true;
  }
  if (fJson.get(fData, "dhtIvl") && fData.success) {
    bufferedDhtIvl = fData.to<int>();
    hasBufferedDhtIvl = true;
  }
  if (fJson.get(fData, "detThr") && fData.success) {
    bufferedDetThr = fData.to<int>();
    hasBufferedDetThr = true;
  }
  if (fJson.get(fData, "debMs") && fData.success) {
    bufferedDebMs = fData.to<int>();
    hasBufferedDebMs = true;
  }

  int alarmValue = 0;
  uint32_t bootCount = 0;
  int64_t slot1Timer = 0;
  int64_t slot2Timer = 0;
  float temperature = NAN;
  float humidity = NAN;

  if (fJson.get(fData, "b") && fData.success) {
    int64_t bootCountValue = fData.to<int64_t>();
    if (bootCountValue > 0) {
      bootCount = static_cast<uint32_t>(bootCountValue);
    }
  }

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

  if (!canEnqueue()) {
    Serial.printf("FB skip: init=%d ready=%d wifi=%s q=%u\n",
                  fbInitialized, app.ready(),
                  WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
                  aClient.taskCount());
    return;
  }

  DeviceAlarmState *alarmState = getOrCreateDeviceAlarmState(deviceId);
  if (alarmState != nullptr && alarmValue >= 1 && alarmValue <= 3 && alarmState->lastAlarm != static_cast<uint8_t>(alarmValue)) {
    createAlarmHistoryEntry(deviceId, static_cast<uint8_t>(alarmValue), slot1Timer, slot2Timer, temperature, humidity);
  }

  if (alarmState != nullptr && hasBufferedRR && bootCount > 0 && bootCount > alarmState->lastLoggedBootCount) {
    createResetHistoryEntry(deviceId, static_cast<uint8_t>(bufferedRR), bootCount);
    alarmState->lastLoggedBootCount = bootCount;
    saveLoggedBootCount(deviceId, bootCount);
  }

  if (alarmState != nullptr) {
    alarmState->lastAlarm = static_cast<uint8_t>(alarmValue);
  }

  String json;
  json.reserve(msg.length() + 256);
  json += msg.substring(0, msg.length() - 1);

  if (hasBufferedRR && msg.indexOf("\"rr\":") < 0) {
    json += ",\"rr\":";
    json += bufferedRR;
  }
  if (hasBufferedHoldMs && msg.indexOf("\"holdMs\"") < 0) {
    json += ",\"holdMs\":";
    json += bufferedHoldMs;
  }
  if (hasBufferedWarn && msg.indexOf("\"w1\"") < 0) {
    json += ",\"w1\":";
    json += bufferedWarn[0];
    json += ",\"w2\":";
    json += bufferedWarn[1];
    json += ",\"w3\":";
    json += bufferedWarn[2];
    json += ",\"w4\":";
    json += bufferedWarn[3];
    json += ",\"w5\":";
    json += bufferedWarn[4];
  }
  if (hasBufferedSendIvl && msg.indexOf("\"sendIvl\"") < 0) {
    json += ",\"sendIvl\":";
    json += bufferedSendIvl;
  }
  if (hasBufferedDhtIvl && msg.indexOf("\"dhtIvl\"") < 0) {
    json += ",\"dhtIvl\":";
    json += bufferedDhtIvl;
  }
  if (hasBufferedDetThr && msg.indexOf("\"detThr\"") < 0) {
    json += ",\"detThr\":";
    json += bufferedDetThr;
  }
  if (hasBufferedDebMs && msg.indexOf("\"debMs\"") < 0) {
    json += ",\"debMs\":";
    json += bufferedDebMs;
  }

  json += ",\"ts\":{\".sv\":\"timestamp\"}}";

  String path = String("/projects/UPATrayWatcher/devices/") + deviceId + "/status";
  Database.set<object_t>(aClient, path, object_t(json), fbResult);
  Serial.printf("FB set %s OK\n", path.c_str());
}
