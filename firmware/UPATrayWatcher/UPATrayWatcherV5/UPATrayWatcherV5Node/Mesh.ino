static String lastConfigMsgId = "";
#define FOREVER_SENTINEL 2147483647UL

static bool getJsonString(FirebaseJson &json, const String &path, String &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<String>();
    return true;
  }
  return false;
}

static bool getJsonULong(FirebaseJson &json, const String &path, unsigned long &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    int64_t value = data.to<int64_t>();
    if (value >= 0) {
      out = static_cast<unsigned long>(value);
      return true;
    }
  }
  return false;
}

static bool getJsonBool(FirebaseJson &json, const String &path, bool &out) {
  FirebaseJsonData data;
  if (!(json.get(data, path) && data.success)) {
    return false;
  }

  String raw = data.to<String>();
  raw.trim();
  raw.toLowerCase();
  if (raw == "true" || raw == "1") {
    out = true;
    return true;
  }
  if (raw == "false" || raw == "0") {
    out = false;
    return true;
  }

  return false;
}

static void sendConfigAck(uint32_t targetNodeId, const String &msgId, const String &statusText) {
  if (msgId.length() == 0) {
    return;
  }

  FirebaseJson ack;
  ack.set("type", "ack");
  ack.set("did", currentDeviceId);
  ack.set("msgId", msgId);
  ack.set("status", statusText);

  String payload;
  ack.toString(payload, false);
  mesh.sendSingle(targetNodeId, payload);
}

void handleMeshReceive(uint32_t from, const String &msg) {
  FirebaseJson json(msg);
  String type;
  if (!getJsonString(json, "type", type)) {
    return;
  }

  if (type == "crashAck") {
    String msgId;
    if (getJsonString(json, "msgId", msgId)) {
      handleCrashContextAck(msgId);
    }
    return;
  }

  if (type == "reboot") {
    String targetDeviceId;
    if (getJsonString(json, "did", targetDeviceId) && targetDeviceId != currentDeviceId) {
      return;
    }

    String msgId;
    if (getJsonString(json, "msgId", msgId)) {
      sendConfigAck(from, msgId, "ok");
    }

    Serial.printf("CMD: reboot accepted| from: %u| device: %s\n", static_cast<unsigned>(from), currentDeviceId.c_str());
    delay(100);
    ESP.restart();
    return;
  }

  if (type == "mute") {
    String targetDeviceId;
    if (getJsonString(json, "did", targetDeviceId) && targetDeviceId != currentDeviceId) {
      return;
    }

    String msgId;
    bool hasMsgId = getJsonString(json, "msgId", msgId);

    unsigned long durationMs = 0;
    if (!getJsonULong(json, "durationMs", durationMs)) {
      sendConfigAck(from, msgId, "invalid");
      return;
    }

    if (durationMs >= FOREVER_SENTINEL) {
      mutedUntil = UINT32_MAX;
    } else {
      mutedUntil = durationMs > 0 ? millis() + durationMs : 0;
    }
    savePendingMute(durationMs);
    stopLocateSignal();
    setBuzzer(false);
    setIndicatorRelay(false);
    setRelayLamp1(false);
    setRelayLamp2(false);
    sendNodeStatus();

    if (hasMsgId) {
      sendConfigAck(from, msgId, "ok");
    }

    Serial.printf("CMD: mute applied| from: %u| device: %s| durationMs: %lu| mutedUntil: %lu\n", static_cast<unsigned>(from), currentDeviceId.c_str(), durationMs, mutedUntil);
    return;
  }

  if (type == "locate") {
    String targetDeviceId;
    if (getJsonString(json, "did", targetDeviceId) && targetDeviceId != currentDeviceId) {
      return;
    }

    String msgId;
    bool hasMsgId = getJsonString(json, "msgId", msgId);
    startLocateSignal();

    if (hasMsgId) {
      sendConfigAck(from, msgId, "ok");
    }

    Serial.printf("CMD: locate triggered| from: %u| device: %s\n", static_cast<unsigned>(from), currentDeviceId.c_str());
    return;
  }

  if (type != "config") {
    return;
  }

  String targetDeviceId;
  if (getJsonString(json, "did", targetDeviceId) && targetDeviceId != currentDeviceId) {
    return;
  }

  String msgId;
  bool hasMsgId = getJsonString(json, "msgId", msgId);
  if (hasMsgId && msgId == lastConfigMsgId) {
    sendConfigAck(from, msgId, "duplicate");
    return;
  }

  FirebaseJsonData fieldCheck;

  bool hasTimerConfig = json.get(fieldCheck, "holdMs") && fieldCheck.success;
  bool hasSensorConfig = json.get(fieldCheck, "sendIvl") && fieldCheck.success;

  if (!hasTimerConfig && !hasSensorConfig) {
    sendConfigAck(from, msgId, "invalid");
    return;
  }

  bool applied = false;

  if (hasTimerConfig) {
    unsigned long nextHoldMs = 0;
    unsigned long nextWarn1 = 0;
    unsigned long nextWarn2 = 0;
    unsigned long nextWarn3 = 0;
    unsigned long nextWarn4 = 0;
    unsigned long nextWarn5 = 0;

    if (!getJsonULong(json, "holdMs", nextHoldMs) || !getJsonULong(json, "w1", nextWarn1) || !getJsonULong(json, "w2", nextWarn2) || !getJsonULong(json, "w3", nextWarn3) || !getJsonULong(json, "w4", nextWarn4) || !getJsonULong(json, "w5", nextWarn5)) {
      sendConfigAck(from, msgId, "invalid");
      return;
    }

    String error;
    if (!isTimerConfigValid(nextHoldMs, nextWarn1, nextWarn2, nextWarn3, nextWarn4, nextWarn5, error)) {
      Serial.printf("CFG: timer rejected| device: %s| reason: %s\n", currentDeviceId.c_str(), error.c_str());
      sendConfigAck(from, msgId, "invalid");
      return;
    }

    applyTimerConfig(nextHoldMs, nextWarn1, nextWarn2, nextWarn3, nextWarn4, nextWarn5);
    saveTimerConfig();
    applied = true;

    Serial.printf("CFG: timer applied| device: %s| hold: %lu| w1: %lu| w2: %lu| w3: %lu| w4: %lu| w5: %lu\n",
                  currentDeviceId.c_str(),
                  trayHoldMs,
                  warningThresholds[0],
                  warningThresholds[1],
                  warningThresholds[2],
                  warningThresholds[3],
                  warningThresholds[4]);
  }

  if (hasSensorConfig) {
    unsigned long nextSendIvl = 0;
    unsigned long nextDhtIvl = 0;
    unsigned long nextDetThr = 0;
    unsigned long nextDebMs = 0;
    bool nextInv1 = sensorInvert1;
    bool nextInv2 = sensorInvert2;
    bool inv1Present = json.get(fieldCheck, "inv1") && fieldCheck.success;
    bool inv2Present = json.get(fieldCheck, "inv2") && fieldCheck.success;

    if (!getJsonULong(json, "sendIvl", nextSendIvl) || !getJsonULong(json, "dhtIvl", nextDhtIvl) || !getJsonULong(json, "detThr", nextDetThr) || !getJsonULong(json, "debMs", nextDebMs)) {
      sendConfigAck(from, msgId, "invalid");
      return;
    }

    if ((inv1Present && !getJsonBool(json, "inv1", nextInv1)) || (inv2Present && !getJsonBool(json, "inv2", nextInv2))) {
      sendConfigAck(from, msgId, "invalid");
      return;
    }

    String error;
    if (!isSensorConfigValid(nextSendIvl, nextDhtIvl, static_cast<uint16_t>(nextDetThr), nextDebMs, nextInv1, nextInv2, error)) {
      Serial.printf("CFG: sensor rejected| device: %s| reason: %s\n", currentDeviceId.c_str(), error.c_str());
      sendConfigAck(from, msgId, "invalid");
      return;
    }

    applySensorConfig(nextSendIvl, nextDhtIvl, static_cast<uint16_t>(nextDetThr), nextDebMs, nextInv1, nextInv2);
    saveSensorConfig();
    applied = true;

    Serial.printf("CFG: sensor applied| device: %s| sendIvl: %lu| dhtIvl: %lu| detThr: %u| debMs: %lu| inv1: %s| inv2: %s\n",
                  currentDeviceId.c_str(), nodeSendIntervalMs, dhtReadIntervalMs, trayDetectThresholdRaw, sensorDebounceMs, sensorInvert1 ? "true" : "false", sensorInvert2 ? "true" : "false");
  }

  if (!applied) {
    sendConfigAck(from, msgId, "invalid");
    return;
  }

  resetNodeStatusFlags();
  sendNodeStatus();

  if (hasMsgId) {
    lastConfigMsgId = msgId;
    sendConfigAck(from, msgId, "ok");
  }
}
