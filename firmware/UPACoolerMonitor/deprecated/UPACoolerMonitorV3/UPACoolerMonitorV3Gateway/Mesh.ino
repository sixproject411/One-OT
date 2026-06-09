void setupMesh(const String& ssid, const String& pass) {
  ReliabilityConfig config;
  config.maxRetries = 3;
  config.adaptiveTimeout = true;
  config.baseTimeoutPerHopMs = 150;
  config.enableHeartbeat = true;
  config.heartbeatIntervalMs = 30000;
  config.debugMsgTypes = ERROR | STARTUP | CONNECTION;
  mesh.setConfig(config);

  mesh.onReceive(onReceive);
  mesh.onDelivery(onDelivery);
  mesh.onChangedConnections(onChangedConnections);

  mesh.autoSetChannelForSSID(ssid.c_str(), MESH_CHANNEL);
  mesh.begin();
  mesh.stationManual(ssid.c_str(), pass.c_str(), 0);
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void handleStatusMessage(const JsonDocument& doc) {
  String deviceId = doc["deviceId"] | "";
  if (deviceId != TARGET_DEVICE_ID) {
    return;
  }

  uint32_t nodeId = doc["nodeId"] | 0;
  if (nodeId != 0) {
    targetNodeId = nodeId;
  }

  JsonVariantConst data = doc["data"];
  String ledState = data["ledState"] | "";
  if (ledState.length() == 0) {
    return;
  }

  publishDeviceStatus(deviceId, ledState);
  logBlinkHistoryIfNeeded(deviceId, ledState);
  if (!infoSent) {
    publishDeviceInfoOnce();
  }
}

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
  if (type == MsgType::Status) {
    String deviceId = doc["deviceId"] | "";
    uint32_t nodeId = doc["nodeId"] | 0;
    JsonVariantConst data = doc["data"];
    String ledState = data["ledState"] | "";
    Serial.printf("[RX] type=Status from=%u deviceId=%s nodeId=%u ledState=%s\n", from, deviceId.c_str(), nodeId, ledState.c_str());
  } else {
    Serial.printf("[RX] type=%u from=%u\n", static_cast<unsigned>(type), from);
  }
  if (type == MsgType::Status) {
    handleStatusMessage(doc);
  }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
  if (status == DeliveryStatus::Delivered) {
    Serial.printf("[OK] msg %u -> %u\n", msgId, targetNode);
  } else if (status == DeliveryStatus::Failed) {
    Serial.printf("[FAIL] msg %u -> %u\n", msgId, targetNode);
  }
}

void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u repeaters=%u\n", mesh.nodeId(), mesh.nodeCount(), mesh.getRepeaterCount());
}
