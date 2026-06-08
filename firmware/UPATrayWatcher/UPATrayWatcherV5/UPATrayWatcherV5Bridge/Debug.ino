const char *getBridgeWiFiStatusLabel() {
  return WiFi.status() == WL_CONNECTED ? "Connected" : "Waiting";
}

String getBridgeIpLabel() {
  return WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "-";
}

const char *getBridgeFirebaseStatusLabel() {
  if (!fbInitialized) {
    return "INIT";
  }

  return app.ready() ? "READY" : "WAIT";
}

size_t countActiveDeviceAlarms() {
  size_t activeCount = 0;

  for (size_t index = 0; index < deviceAlarmStateCount; index++) {
    if (deviceAlarmStates[index].lastAlarm > 0) {
      activeCount++;
    }
  }

  return activeCount;
}

void printBridgeStatusLine() {
  Serial.printf(
    "WiFi: %s| ch: %u| ip: %s| Mesh: %u nodes| Firebase: %s| Queue: %u| Devices: %u| Alarms: %u active\n",
    getBridgeWiFiStatusLabel(),
    WiFi.status() == WL_CONNECTED ? WiFi.channel() : meshChannel,
    getBridgeIpLabel().c_str(),
    static_cast<unsigned>(mesh.getNodeList().size()),
    getBridgeFirebaseStatusLabel(),
    aClient.taskCount(),
    static_cast<unsigned>(deviceCount),
    static_cast<unsigned>(countActiveDeviceAlarms())
  );
}

void printBridgeReceiveLine(
  uint32_t from,
  const String &deviceId,
  const String &messageType,
  int alarmValue,
  uint32_t bootCount,
  bool queuedToFirebase) {
  String typeLabel = messageType;
  if (typeLabel.length() == 0) {
    typeLabel = "status";
  }

  Serial.printf(
    "RX: node: %u| device: %s| type: %s| alarm: %d| boot: %lu| WiFi: %s| ch: %u| Firebase: %s| Queue: %u| RTDB: %s\n",
    static_cast<unsigned>(from),
    deviceId.c_str(),
    typeLabel.c_str(),
    alarmValue,
    static_cast<unsigned long>(bootCount),
    WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
    WiFi.status() == WL_CONNECTED ? WiFi.channel() : meshChannel,
    getBridgeFirebaseStatusLabel(),
    aClient.taskCount(),
    queuedToFirebase ? "queued" : "skip"
  );
}

void printBridgeAckLine(const String &deviceId, uint64_t requestedAt) {
  Serial.printf(
    "ACK: device: %s| requestedAt: %llu| WiFi: %s| ch: %u| Firebase: %s| Queue: %u\n",
    deviceId.c_str(),
    requestedAt,
    WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
    WiFi.status() == WL_CONNECTED ? WiFi.channel() : meshChannel,
    getBridgeFirebaseStatusLabel(),
    aClient.taskCount()
  );
}
