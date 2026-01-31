void initMesh() {
  mesh.setDebugMsgTypes(ERROR | STARTUP);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, &userScheduler, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.onReceive(&receivedCallback);
  mesh.setContainsRoot(true);
}

const char *getLedStateLabel() {
  if (feedbackState == FEEDBACK_ERROR) {
    return "blink";
  }
  if (feedbackState == FEEDBACK_ON) {
    return "on";
  }
  return "off";
}

void sendStatus() {
  StaticJsonDocument<512> doc;
  doc["type"] = "status";
  doc["deviceId"] = DEVICE_ID;
  doc["deviceName"] = DEVICE_NAME;
  doc["location"] = DEVICE_LOCATION;
  doc["firmware"] = DEVICE_FIRMWARE;
  doc["nodeId"] = mesh.getNodeId();
  doc["ledState"] = getLedStateLabel();
  doc["timestamp"] = millis();
  doc["uptimeSeconds"] = millis() / 1000;
  doc["feedbackMode"] = feedbackMode;
  doc["feedbackThreshold"] = feedbackThreshold;
  doc["relayActive"] = isRelayOn;
  doc["rawFeedback"] = rawFeedbackState ? 1 : 0;
  doc["stableFeedback"] = debouncedFeedbackState ? 1 : 0;
  doc["adc"] = lastFeedbackAdc;
  String payload;
  serializeJson(doc, payload);
  if (gatewayNodeId != 0) {
    mesh.sendSingle(gatewayNodeId, payload);
  } else {
    mesh.sendBroadcast(payload);
  }
}

void sendAck(uint32_t to, int state) {
  StaticJsonDocument<256> doc;
  doc["type"] = "ack";
  doc["deviceId"] = DEVICE_ID;
  doc["nodeId"] = mesh.getNodeId();
  doc["state"] = state;
  doc["ts"] = millis();
  String payload;
  serializeJson(doc, payload);
  mesh.sendSingle(to, payload);
}

void receivedCallback(uint32_t from, String &msg) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    return;
  }

  const char *type = doc["type"] | "";
  if (strcmp(type, "hello") == 0) {
    const char *role = doc["role"] | "";
    if (strcmp(role, "gateway") == 0) {
      gatewayNodeId = from;
    }
    return;
  }

  if (strcmp(type, "control") != 0) {
    return;
  }

  const char *targetId = doc["deviceId"] | "";
  if (targetId[0] != '\0' && strcmp(targetId, DEVICE_ID) != 0) {
    return;
  }

  int state = doc["state"] | 0;
  if (doc.containsKey("pulseMs")) {
    int nextPulse = doc["pulseMs"].as<int>();
    if (nextPulse > 0 && nextPulse <= RELAY_PULSE_MAX_MS) {
      relayPulseMs = static_cast<uint16_t>(nextPulse);
    }
  }
  if (doc.containsKey("feedbackMode")) {
    int nextMode = doc["feedbackMode"].as<int>();
    if (nextMode == FEEDBACK_MODE_DIGITAL || nextMode == FEEDBACK_MODE_ANALOG) {
      feedbackMode = static_cast<uint8_t>(nextMode);
    }
  }
  if (doc.containsKey("feedbackThreshold")) {
    int nextThreshold = doc["feedbackThreshold"].as<int>();
    if (nextThreshold > 0 && nextThreshold <= FEEDBACK_THRESHOLD_MAX) {
      feedbackThreshold = static_cast<uint16_t>(nextThreshold);
    }
  }

  if (state == 1) {
    startRelayPulse();
  }

  sendAck(from, state);
}
