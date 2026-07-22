void handleReceive(uint32_t from, const String &msg) {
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

  if (hasType && messageType == "crashContext") {
    const bool enqueued = canEnqueueFirestore();
    if (enqueued) {
      createCrashLogEntry(deviceId, fJson);
    }
    if (fJson.get(fData, "msgId") && fData.success) {
      FirebaseJson ack;
      ack.set("type", "crashAck");
      ack.set("did", deviceId);
      ack.set("msgId", fData.to<String>());
      String ackPayload;
      ack.toString(ackPayload, false);
      mesh.sendSingle(from, ackPayload);
    }
    printBridgeReceiveLine(from, deviceId, messageType, 0, 0, enqueued);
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
    if (canEnqueueRtdb()) {
      Database.set<number_t>(aClient, getDeviceControlAckedAtPath(device->deviceId), number_t(device->lastAckedRequestedAt), processResult, "controlAck");
    }
    clearPendingControl(device);
    printBridgeAckLine(device->deviceId, device->lastAckedRequestedAt);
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

  const bool canWriteFirestore = canEnqueueFirestore();
  const bool canWriteRtdb = canEnqueueRtdb();
  if (!canWriteFirestore && !canWriteRtdb) {
    printBridgeReceiveLine(from, deviceId, messageType, alarmValue, bootCount, false);
    return;
  }

  DeviceAlarmState *alarmState = getOrCreateDeviceAlarmState(deviceId);
  if (alarmState != nullptr && alarmValue >= 1 && alarmValue <= 3 && alarmState->lastAlarm != static_cast<uint8_t>(alarmValue)) {
    if (canWriteFirestore) {
      createAlarmHistoryEntry(deviceId, static_cast<uint8_t>(alarmValue), slot1Timer, slot2Timer, temperature, humidity);
    }
  }

  if (alarmState != nullptr && device->hasBufferedRR && bootCount > 0 && bootCount > alarmState->lastLoggedBootCount) {
    if (canWriteFirestore) {
      createResetHistoryEntry(deviceId, static_cast<uint8_t>(device->bufferedRR), bootCount);
    }
    alarmState->lastLoggedBootCount = bootCount;
    saveLoggedBootCount(deviceId, bootCount);
  }

  if (alarmState != nullptr) {
    alarmState->lastAlarm = static_cast<uint8_t>(alarmValue);
  }

  if (!canEnqueueRtdb()) {
    printBridgeReceiveLine(from, deviceId, messageType, alarmValue, bootCount, false);
    return;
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

  String path = getGatewayPath() + "/devices/" + deviceId + "/status";
  Database.set<object_t>(aClient, path, object_t(json), processResult, "deviceStatus");
  printBridgeReceiveLine(from, deviceId, messageType, alarmValue, bootCount, true);
}
