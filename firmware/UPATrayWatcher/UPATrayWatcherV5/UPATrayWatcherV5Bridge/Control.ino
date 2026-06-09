String getDeviceControlPath(const String &deviceId) {
  return String("/projects/UPATrayWatcher/devices/") + deviceId + "/control";
}

String getDeviceControlAckedAtPath(const String &deviceId) {
  return getDeviceControlPath(deviceId) + "/lastAckedAt";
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

DeviceEntry *getDeviceById(const String &deviceId) {
  for (size_t i = 0; i < deviceCount; i++) {
    if (devices[i].active && devices[i].deviceId == deviceId) {
      return &devices[i];
    }
  }

  return nullptr;
}

DeviceEntry *getOrCreateDevice(const String &deviceId, uint32_t nodeId) {
  DeviceEntry *entry = getDeviceById(deviceId);
  if (entry != nullptr) {
    entry->nodeId = nodeId;
    return entry;
  }

  if (deviceCount >= FIREBASE_ASYNC_QUEUE_LIMIT) {
    return nullptr;
  }

  DeviceEntry &next = devices[deviceCount++];
  next.active = true;
  next.deviceId = deviceId;
  next.nodeId = nodeId;
  next.bufferedRR = 0;
  next.hasBufferedRR = false;
  next.bufferedHoldMs = 0;
  next.hasBufferedHoldMs = false;
  for (uint8_t index = 0; index < 5; index++) {
    next.bufferedWarn[index] = 0;
  }
  next.hasBufferedWarn = false;
  next.bufferedSendIvl = 0;
  next.hasBufferedSendIvl = false;
  next.bufferedDhtIvl = 0;
  next.hasBufferedDhtIvl = false;
  next.bufferedDetThr = 0;
  next.hasBufferedDetThr = false;
  next.bufferedDebMs = 0;
  next.hasBufferedDebMs = false;
  next.bufferedInv1 = false;
  next.hasBufferedInv1 = false;
  next.bufferedInv2 = false;
  next.hasBufferedInv2 = false;
  next.lastControlPollMs = 0;
  next.lastAckedRequestedAt = 0;
  next.pendingRequestedAt = 0;
  next.pendingMsgId = "";
  next.pendingPayload = "";
  next.pendingSentMs = 0;
  next.pendingRetryCount = 0;
  next.pendingActive = false;
  return &next;
}

bool sendPendingControl(DeviceEntry *device) {
  if (device == nullptr || !device->pendingActive) {
    return false;
  }

  if (device->nodeId == 0 || !mesh.isConnected(device->nodeId)) {
    return false;
  }

  if (device->pendingPayload.length() == 0) {
    return false;
  }

  if (!mesh.sendSingle(device->nodeId, device->pendingPayload)) {
    return false;
  }

  device->pendingSentMs = millis();
  Serial.printf("CFG: send| device: %s| req: %llu| retry: %u\n", device->deviceId.c_str(), device->pendingRequestedAt, device->pendingRetryCount);
  return true;
}

void clearPendingControl(DeviceEntry *device) {
  if (device == nullptr) {
    return;
  }

  device->pendingRequestedAt = 0;
  device->pendingMsgId = "";
  device->pendingPayload = "";
  device->pendingSentMs = 0;
  device->pendingRetryCount = 0;
  device->pendingActive = false;
}

void handlePendingControlRetries() {
  unsigned long now = millis();
  for (size_t i = 0; i < deviceCount; i++) {
    DeviceEntry &device = devices[i];
    if (!device.active || !device.pendingActive) {
      continue;
    }

    if (device.pendingSentMs == 0) {
      sendPendingControl(&device);
      continue;
    }

    if (now - device.pendingSentMs < ACK_TIMEOUT_MS) {
      continue;
    }

    if (device.pendingRetryCount < ACK_MAX_RETRY) {
      device.pendingRetryCount++;
      device.pendingSentMs = 0;
      continue;
    }

    Serial.printf("CFG: timeout| device: %s| req: %llu\n", device.deviceId.c_str(), device.pendingRequestedAt);
    clearPendingControl(&device);
  }
}

void processControlResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  if (pendingControlDeviceId.length() == 0) {
    return;
  }

  pendingControlSinceMs = 0;
  DeviceEntry *device = getDeviceById(pendingControlDeviceId);
  pendingControlDeviceId = "";
  if (device == nullptr) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  FirebaseJson json(payload);
  FirebaseJsonData data;

  int64_t requestedAt = 0;
  if (!(json.get(data, "lastRequestedAt") && data.success)) {
    return;
  }
  requestedAt = data.to<int64_t>();

  if (device->lastAckedRequestedAt == 0) {
    int64_t rtdbAckedAt = 0;
    if (json.get(data, "lastAckedAt") && data.success) {
      rtdbAckedAt = data.to<int64_t>();
      if (rtdbAckedAt > 0) {
        device->lastAckedRequestedAt = static_cast<uint64_t>(rtdbAckedAt);
        Serial.printf("CFG: recovered ack| device: %s| ackedAt: %lld\n", device->deviceId.c_str(), rtdbAckedAt);
      }
    }
  }

  if (requestedAt <= 0 || static_cast<uint64_t>(requestedAt) <= device->lastAckedRequestedAt) {
    return;
  }

  bool hasReboot = json.get(data, "reboot") && data.success && data.to<int>() == 1;
  bool hasLocate = json.get(data, "locate") && data.success && data.to<int>() == 1;
  bool hasMute = json.get(data, "mute") && data.success && data.to<int>() >= 0;

  if (hasReboot) {
    FirebaseJson out;
    out.set("type", "reboot");
    out.set("did", device->deviceId);
    out.set("msgId", createRequestId());

    String msg;
    out.toString(msg, false);

    if (device->nodeId == 0 || !mesh.isConnected(device->nodeId)) {
      return;
    }

    if (!mesh.sendSingle(device->nodeId, msg)) {
      return;
    }

    device->lastAckedRequestedAt = static_cast<uint64_t>(requestedAt);
    clearPendingControl(device);
    if (canEnqueue()) {
      Database.set<number_t>(aClient, getDeviceControlAckedAtPath(device->deviceId), number_t(device->lastAckedRequestedAt), processResult, "rebootAck");
    }
    Serial.printf("CMD: reboot sent| device: %s| req: %llu| status: done\n", device->deviceId.c_str(), device->lastAckedRequestedAt);
    return;
  }

  if (hasLocate) {
    FirebaseJson out;
    out.set("type", "locate");
    out.set("did", device->deviceId);
    out.set("msgId", createRequestId());

    String msg;
    out.toString(msg, false);

    if (device->nodeId == 0 || !mesh.isConnected(device->nodeId)) {
      return;
    }

    if (!mesh.sendSingle(device->nodeId, msg)) {
      return;
    }

    device->lastAckedRequestedAt = static_cast<uint64_t>(requestedAt);
    clearPendingControl(device);
    if (canEnqueue()) {
      Database.set<number_t>(aClient, getDeviceControlAckedAtPath(device->deviceId), number_t(device->lastAckedRequestedAt), processResult, "locateAck");
    }
    Serial.printf("CMD: locate sent| device: %s| req: %llu| status: done\n", device->deviceId.c_str(), device->lastAckedRequestedAt);
    return;
  }

  if (hasMute) {
    int durationMs = data.to<int>();

    if (device->pendingActive && device->pendingRequestedAt == static_cast<uint64_t>(requestedAt)) {
      return;
    }

    FirebaseJson out;
    out.set("type", "mute");
    out.set("did", device->deviceId);
    String msgId = createRequestId();
    out.set("msgId", msgId);
    out.set("durationMs", durationMs);

    String msg;
    out.toString(msg, false);

    device->pendingRequestedAt = static_cast<uint64_t>(requestedAt);
    device->pendingMsgId = msgId;
    device->pendingPayload = msg;
    device->pendingSentMs = 0;
    device->pendingRetryCount = 0;
    device->pendingActive = true;
    sendPendingControl(device);
    Serial.printf("CMD: mute send| device: %s| req: %llu| durationMs: %d\n", device->deviceId.c_str(), device->pendingRequestedAt, durationMs);
    return;
  }

  bool hasTimerConfig = json.get(data, "holdMs") && data.success;
  bool hasSensorConfig = json.get(data, "sendIvl") && data.success;

  if (!hasTimerConfig && !hasSensorConfig) {
    return;
  }

  if (device->pendingActive && device->pendingRequestedAt == static_cast<uint64_t>(requestedAt)) {
    return;
  }

  FirebaseJson out;
  out.set("type", "config");
  out.set("did", device->deviceId);
  String msgId = createRequestId();
  out.set("msgId", msgId);

  if (hasTimerConfig) {
    int holdMs = 0, w1 = 0, w2 = 0, w3 = 0, w4 = 0, w5 = 0;

    if (!(json.get(data, "holdMs") && data.success)) return;
    holdMs = data.to<int>();
    if (!(json.get(data, "w1") && data.success)) return;
    w1 = data.to<int>();
    if (!(json.get(data, "w2") && data.success)) return;
    w2 = data.to<int>();
    if (!(json.get(data, "w3") && data.success)) return;
    w3 = data.to<int>();
    if (!(json.get(data, "w4") && data.success)) return;
    w4 = data.to<int>();
    if (!(json.get(data, "w5") && data.success)) return;
    w5 = data.to<int>();

    out.set("holdMs", holdMs);
    out.set("w1", w1);
    out.set("w2", w2);
    out.set("w3", w3);
    out.set("w4", w4);
    out.set("w5", w5);
  }

  if (hasSensorConfig) {
    int sendIvl = 0, dhtIvl = 0, detThr = 0, debMs = 0;
    bool inv1 = device->hasBufferedInv1 ? device->bufferedInv1 : DEFAULT_SENSOR_INVERT_1;
    bool inv2 = device->hasBufferedInv2 ? device->bufferedInv2 : DEFAULT_SENSOR_INVERT_2;

    if (!(json.get(data, "sendIvl") && data.success)) return;
    sendIvl = data.to<int>();
    if (!(json.get(data, "dhtIvl") && data.success)) return;
    dhtIvl = data.to<int>();
    if (!(json.get(data, "detThr") && data.success)) return;
    detThr = data.to<int>();
    if (!(json.get(data, "debMs") && data.success)) return;
    debMs = data.to<int>();

    bool inv1Present = json.get(data, "inv1") && data.success;
    bool inv2Present = json.get(data, "inv2") && data.success;
    if ((inv1Present && !getJsonBool(json, "inv1", inv1)) || (inv2Present && !getJsonBool(json, "inv2", inv2))) return;

    out.set("sendIvl", sendIvl);
    out.set("dhtIvl", dhtIvl);
    out.set("detThr", detThr);
    out.set("debMs", debMs);
    out.set("inv1", inv1);
    out.set("inv2", inv2);
  }

  String msg;
  out.toString(msg, false);

  device->pendingRequestedAt = static_cast<uint64_t>(requestedAt);
  device->pendingMsgId = msgId;
  device->pendingPayload = msg;
  device->pendingSentMs = 0;
  device->pendingRetryCount = 0;
  device->pendingActive = true;
  sendPendingControl(device);
}

void pollControlIfDue() {
  unsigned long now = millis();

  if (pendingControlDeviceId.length() > 0) {
    if (now - pendingControlSinceMs >= 10000) {
      pendingControlDeviceId = "";
      pendingControlSinceMs = 0;
    }
    return;
  }

  if (!canEnqueue()) {
    return;
  }

  for (size_t i = 0; i < deviceCount; i++) {
    DeviceEntry &device = devices[i];
    if (!device.active || device.nodeId == 0) {
      continue;
    }
    if (device.pendingActive) {
      continue;
    }
    if (now - device.lastControlPollMs < FIREBASE_CONTROL_POLL_MS) {
      continue;
    }

    device.lastControlPollMs = now;
    pendingControlDeviceId = device.deviceId;
    pendingControlSinceMs = now;
    Database.get(aClient, getDeviceControlPath(device.deviceId), controlResult);
    break;
  }
}
