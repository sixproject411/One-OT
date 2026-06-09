void updateMeshIndicator() {
  bool isConnected = mesh.nodeCount() > 0;
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}

void sendStatusIfDue() {
  if (millis() - lastStatusUploadMs < STATUS_INTERVAL_MS) {
    return;
  }

  lastStatusUploadMs = millis();
  statusData.clear();
  statusData["ledState"] = getLedStateString();
  statusData["relayOn"] = isRelayOn;
  statusData["timestamp"] = static_cast<uint64_t>(millis());
  mesh.broadcast(MsgType::Status, statusData);
}

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
  if (type != MsgType::Control) {
    Serial.printf("[RX] type=%u from=%u\n", static_cast<unsigned>(type), from);
    return;
  }

  JsonVariantConst data = doc["data"];
  if (data.isNull()) {
    Serial.printf("[RX] type=Control from=%u data=null\n", from);
    return;
  }

  int statePreview = data["state"] | 0;
  int pulsePreview = data["pulseMs"] | -1;
  int modePreview = data["feedbackMode"] | -1;
  int thresholdPreview = data["feedbackThreshold"] | -1;
  Serial.printf(
      "[RX] type=Control from=%u state=%d pulseMs=%d feedbackMode=%d feedbackThreshold=%d\n",
      from,
      statePreview,
      pulsePreview,
      modePreview,
      thresholdPreview);

  int state = data["state"] | 0;
  if (state == 1) {
    startRelayPulse();
  }

  int pulseValue = data["pulseMs"] | -1;
  if (pulseValue > 0) {
    uint16_t nextPulseMs = pulseValue > RELAY_PULSE_MAX_MS
                             ? RELAY_PULSE_MAX_MS
                             : static_cast<uint16_t>(pulseValue);
    if (nextPulseMs != relayPulseMs) {
      relayPulseMs = nextPulseMs;
      preferences.putUShort("pulseMs", relayPulseMs);
    }
  }

  int modeValue = data["feedbackMode"] | -1;
  if (modeValue == FEEDBACK_MODE_DIGITAL || modeValue == FEEDBACK_MODE_ANALOG) {
    uint8_t nextMode = static_cast<uint8_t>(modeValue);
    if (nextMode != feedbackMode) {
      feedbackMode = nextMode;
      preferences.putUChar("fbMode", feedbackMode);
    }
  }

  int thresholdValue = data["feedbackThreshold"] | -1;
  if (thresholdValue > 0) {
    uint16_t nextThreshold = thresholdValue > FEEDBACK_THRESHOLD_MAX
                               ? FEEDBACK_THRESHOLD_MAX
                               : static_cast<uint16_t>(thresholdValue);
    if (nextThreshold != feedbackThreshold) {
      feedbackThreshold = nextThreshold;
      preferences.putUShort("fbTh", feedbackThreshold);
    }
  }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
  if (status == DeliveryStatus::Failed) {
    Serial.printf("[FAIL] msg %u\n", msgId);
  }
}

void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u\n", mesh.nodeId(), mesh.nodeCount());
}
