void updateWifiIndicator() {
  bool isConnected = WiFi.status() == WL_CONNECTED;
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}

void receivedCallback(uint32_t from, String &msg) {
  if (debugMeshRx) {
    Serial.print(F("MESH_RX "));
    Serial.print(from);
    Serial.print(F(" "));
    Serial.println(msg);
  }
  FirebaseJson json(msg);
  String type;
  if (!getJsonString(json, "type", type)) {
    return;
  }

  if (type == "bridge_announce") {
    return;
  }

  String deviceId;
  if (!getJsonString(json, "deviceId", deviceId)) {
    return;
  }

  DeviceEntry *device = getOrCreateDevice(deviceId, from);
  if (!device) {
    return;
  }

  if (type == "ack") {
    String msgId;
    if (!getJsonString(json, "msgId", msgId)) {
      return;
    }
    if (!device->pendingActive) {
      return;
    }
    if (device->pendingMsgId != msgId) {
      return;
    }
    Database.set<number_t>(aClient, getDeviceControlAckedAtPath(device->deviceId), number_t(device->lastRequestedAt), firebaseResult);
    clearPendingControl(device);
    return;
  }

  if (type == "info") {
    String name;
    String location;
    String firmware;
    if (getJsonString(json, "payload/name", name)) {
      device->name = name;
    }
    if (getJsonString(json, "payload/location", location)) {
      device->location = location;
    }
    if (getJsonString(json, "payload/firmware", firmware)) {
      device->firmware = firmware;
    }
    device->infoSent = false;
    publishDeviceInfo(device);
    return;
  }

  if (type == "status") {
    String ledState;
    if (!getJsonString(json, "payload/ledState", ledState)) {
      return;
    }

    int raw = -1;
    getJsonInt(json, "payload/raw", raw);
    int adc = -1;
    getJsonInt(json, "payload/adc", adc);

    device->lastLedState = ledState;
    device->lastFeedbackRaw = raw;
    device->lastFeedbackAdc = adc;
    publishDeviceStatusIfDue(device, ledState);
    return;
  }

  if (type == "blink_event") {
    createBlinkHistoryEntry(device);
    return;
  }
}

void announceBridgeIfDue() {
  unsigned long now = millis();
  if (now - lastAnnounceMs < BRIDGE_ANNOUNCE_INTERVAL_MS) {
    return;
  }
  lastAnnounceMs = now;
  FirebaseJson json;
  json.set("type", "bridge_announce");
  String msg;
  json.toString(msg, false);
  if (debugMeshTx) {
    Serial.print(F("MESH_TX BCAST "));
    Serial.println(msg);
  }
  mesh.sendBroadcast(msg);
}

void setupMesh() {
  mesh.setDebugMsgTypes(ERROR | STARTUP | CONNECTION);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.stationManual(STATION_SSID, STATION_PASSWORD);
  mesh.setRoot(true);
  mesh.setContainsRoot(true);
  mesh.onReceive(&receivedCallback);
}
