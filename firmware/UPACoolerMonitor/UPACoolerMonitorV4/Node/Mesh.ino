void sendMessage(const String &msg) {
  if (bridgeNodeId != 0 && mesh.isConnected(bridgeNodeId)) {
    if (debugMeshTx) {
      Serial.print(F("MESH_TX "));
      Serial.print(bridgeNodeId);
      Serial.print(F(" "));
      Serial.println(msg);
    }
    mesh.sendSingle(bridgeNodeId, msg);
  } else {
    if (debugMeshTx) {
      Serial.print(F("MESH_TX BCAST "));
      Serial.println(msg);
    }
    mesh.sendBroadcast(msg);
  }
}

void sendControlAck(const String &msgId, const String &status) {
  if (msgId.length() == 0) {
    return;
  }
  FirebaseJson json;
  json.set("type", "ack");
  json.set("deviceId", DEVICE_ID);
  json.set("msgId", msgId);
  json.set("status", status);
  String out;
  json.toString(out, false);
  sendMessage(out);
}

void sendInfoIfDue() {
  unsigned long now = millis();
  if (now - lastInfoSendMs < INFO_SEND_INTERVAL_MS) {
    return;
  }

  lastInfoSendMs = now;
  FirebaseJson json;
  json.set("type", "info");
  json.set("deviceId", DEVICE_ID);
  json.set("payload/name", DEVICE_NAME);
  json.set("payload/location", DEVICE_LOCATION);
  json.set("payload/firmware", DEVICE_FIRMWARE);
  String out;
  json.toString(out, false);
  sendMessage(out);
}

void sendStatusIfDue() {
  unsigned long now = millis();
  if (now - lastStatusSendMs < STATUS_SEND_INTERVAL_MS) {
    return;
  }

  lastStatusSendMs = now;
  FirebaseJson json;
  json.set("type", "status");
  json.set("deviceId", DEVICE_ID);
  json.set("payload/ledState", getLedStateString());
  json.set("payload/relay", isRelayOn ? 1 : 0);
  json.set("payload/raw", rawFeedbackState ? 1 : 0);
  json.set("payload/adc", static_cast<int>(lastFeedbackAdc));
  json.set("payload/feedbackState", static_cast<int>(feedbackState));
  json.set("payload/uptimeMs", static_cast<int>(now));
  String out;
  json.toString(out, false);
  sendMessage(out);
}

void sendBlinkEventIfNeeded() {
  String currentState = getLedStateString();
  if (currentState == "blink" && lastLedState != "blink") {
    FirebaseJson json;
    json.set("type", "blink_event");
    json.set("deviceId", DEVICE_ID);
    json.set("payload/uptimeMs", static_cast<int>(millis()));
    String out;
    json.toString(out, false);
    sendMessage(out);
  }
  lastLedState = currentState;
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
    bridgeNodeId = from;
    lastBridgeSeenMs = millis();
    return;
  }

  if (type == "control") {
    handleControlMessage(json);
  }
}

void setupMesh() {
  mesh.setDebugMsgTypes(ERROR | STARTUP | CONNECTION);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.setContainsRoot(true);
  mesh.onReceive(&receivedCallback);
}
