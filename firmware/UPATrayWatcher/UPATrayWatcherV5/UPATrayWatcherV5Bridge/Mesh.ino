static uint8_t detectRouterChannel() {
  if (WiFi.status() == WL_CONNECTED) {
    uint8_t ch = WiFi.channel();
    if (ch == 0) ch = meshChannel;
    Serial.printf("[BRIDGE] Router channel: %u (already connected)\n", ch);
    return ch;
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(stationSsid.c_str(), stationPassword.c_str());
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    attempts++;
  }

  uint8_t ch = WiFi.channel();
  if (ch == 0) ch = meshChannel;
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
    device->bufferedRR = fData.to<int>();
    device->hasBufferedRR = true;
  }
  if (fJson.get(fData, "holdMs") && fData.success) {
    device->bufferedHoldMs = fData.to<int>();
    device->hasBufferedHoldMs = true;
  }
  if (fJson.get(fData, "w1") && fData.success) {
    device->bufferedWarn[0] = fData.to<int>();
    device->hasBufferedWarn = true;
  }
  if (fJson.get(fData, "w2") && fData.success) {
    device->bufferedWarn[1] = fData.to<int>();
  }
  if (fJson.get(fData, "w3") && fData.success) {
    device->bufferedWarn[2] = fData.to<int>();
  }
  if (fJson.get(fData, "w4") && fData.success) {
    device->bufferedWarn[3] = fData.to<int>();
  }
  if (fJson.get(fData, "w5") && fData.success) {
    device->bufferedWarn[4] = fData.to<int>();
  }
  if (fJson.get(fData, "sendIvl") && fData.success) {
    device->bufferedSendIvl = fData.to<int>();
    device->hasBufferedSendIvl = true;
  }
  if (fJson.get(fData, "dhtIvl") && fData.success) {
    device->bufferedDhtIvl = fData.to<int>();
    device->hasBufferedDhtIvl = true;
  }
  if (fJson.get(fData, "detThr") && fData.success) {
    device->bufferedDetThr = fData.to<int>();
    device->hasBufferedDetThr = true;
  }
  if (fJson.get(fData, "debMs") && fData.success) {
    device->bufferedDebMs = fData.to<int>();
    device->hasBufferedDebMs = true;
  }
  if (fJson.get(fData, "inv1") && fData.success) {
    String rawInv1 = fData.to<String>();
    rawInv1.trim();
    rawInv1.toLowerCase();
    if (rawInv1 == "true" || rawInv1 == "1" || rawInv1 == "false" || rawInv1 == "0") {
      device->bufferedInv1 = rawInv1 == "true" || rawInv1 == "1";
      device->hasBufferedInv1 = true;
    }
  }
  if (fJson.get(fData, "inv2") && fData.success) {
    String rawInv2 = fData.to<String>();
    rawInv2.trim();
    rawInv2.toLowerCase();
    if (rawInv2 == "true" || rawInv2 == "1" || rawInv2 == "false" || rawInv2 == "0") {
      device->bufferedInv2 = rawInv2 == "true" || rawInv2 == "1";
      device->hasBufferedInv2 = true;
    }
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

  if (alarmState != nullptr && device->hasBufferedRR && bootCount > 0 && bootCount > alarmState->lastLoggedBootCount) {
    createResetHistoryEntry(deviceId, static_cast<uint8_t>(device->bufferedRR), bootCount);
    alarmState->lastLoggedBootCount = bootCount;
    saveLoggedBootCount(deviceId, bootCount);
  }

  if (alarmState != nullptr) {
    alarmState->lastAlarm = static_cast<uint8_t>(alarmValue);
  }

  String json;
  json.reserve(msg.length() + 256);
  json += msg.substring(0, msg.length() - 1);

  if (device->hasBufferedRR && msg.indexOf("\"rr\":") < 0) {
    json += ",\"rr\":";
    json += device->bufferedRR;
  }
  if (device->hasBufferedHoldMs && msg.indexOf("\"holdMs\"") < 0) {
    json += ",\"holdMs\":";
    json += device->bufferedHoldMs;
  }
  if (device->hasBufferedWarn && msg.indexOf("\"w1\"") < 0) {
    json += ",\"w1\":";
    json += device->bufferedWarn[0];
    json += ",\"w2\":";
    json += device->bufferedWarn[1];
    json += ",\"w3\":";
    json += device->bufferedWarn[2];
    json += ",\"w4\":";
    json += device->bufferedWarn[3];
    json += ",\"w5\":";
    json += device->bufferedWarn[4];
  }
  if (device->hasBufferedSendIvl && msg.indexOf("\"sendIvl\"") < 0) {
    json += ",\"sendIvl\":";
    json += device->bufferedSendIvl;
  }
  if (device->hasBufferedDhtIvl && msg.indexOf("\"dhtIvl\"") < 0) {
    json += ",\"dhtIvl\":";
    json += device->bufferedDhtIvl;
  }
  if (device->hasBufferedDetThr && msg.indexOf("\"detThr\"") < 0) {
    json += ",\"detThr\":";
    json += device->bufferedDetThr;
  }
  if (device->hasBufferedDebMs && msg.indexOf("\"debMs\"") < 0) {
    json += ",\"debMs\":";
    json += device->bufferedDebMs;
  }
  if (device->hasBufferedInv1 && msg.indexOf("\"inv1\"") < 0) {
    json += ",\"inv1\":";
    json += device->bufferedInv1 ? "true" : "false";
  }
  if (device->hasBufferedInv2 && msg.indexOf("\"inv2\"") < 0) {
    json += ",\"inv2\":";
    json += device->bufferedInv2 ? "true" : "false";
  }

  json += ",\"ts\":{\".sv\":\"timestamp\"}}";

  String path = String("/projects/UPATrayWatcher/devices/") + deviceId + "/status";
  Database.set<object_t>(aClient, path, object_t(json), fbResult);
  Serial.printf("FB set %s OK\n", path.c_str());
}
