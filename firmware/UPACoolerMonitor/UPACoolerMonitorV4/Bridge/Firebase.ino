void processFirebaseResult(AsyncResult &aResult) {
  if (!debugFirebase) {
    return;
  }
  if (!aResult.isResult()) {
    return;
  }

  bool showQueue = false;

  if (aResult.isEvent()) {
    Firebase.printf("Event task: %s, msg: %s, code: %d\n", aResult.uid().c_str(), aResult.eventLog().message().c_str(), aResult.eventLog().code());
    showQueue = true;
  }

  if (aResult.isDebug()) {
    Firebase.printf("Debug task: %s, msg: %s\n", aResult.uid().c_str(), aResult.debug().c_str());
    showQueue = true;
  }

  if (aResult.isError()) {
    Firebase.printf("Error task: %s, msg: %s, code: %d\n", aResult.uid().c_str(), aResult.error().message().c_str(), aResult.error().code());
    showQueue = true;
  }

  if (aResult.available()) {
    Firebase.printf("task: %s, payload: %s\n", aResult.uid().c_str(), aResult.c_str());
    showQueue = true;
  }

  if (showQueue) {
    Serial.printf("Queue: %u\n", static_cast<unsigned>(aClient.taskCount()));
  }
}

bool canEnqueue() {
  return app.ready() && WiFi.status() == WL_CONNECTED && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
}

void firebaseInitIfReady() {
  if (firebaseInitialized) {
    return;
  }

  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  set_ssl_client_insecure_and_buffer(ssl_client);
  initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  app.getApp<Firestore::Documents>(Docs);
  Database.url(DATABASE_URL);
  firebaseInitialized = true;
  ensureTimeReady();
}

void publishDeviceInfo(DeviceEntry *device) {
  if (!device || device->infoSent || !canEnqueue()) {
    return;
  }

  JsonWriter writer;
  object_t obj1, obj2, obj3, payload;
  writer.create(obj1, "name", device->name);
  writer.create(obj2, "location", device->location);
  writer.create(obj3, "firmware", device->firmware);
  writer.join(payload, 3, obj1, obj2, obj3);
  Database.set<object_t>(aClient, getDeviceInfoPath(device->deviceId), payload, firebaseResult);
  device->infoSent = true;
}

void publishDeviceStatusIfDue(DeviceEntry *device, const String &ledState) {
  if (!device || !canEnqueue()) {
    return;
  }

  if (millis() - device->lastStatusUploadMs < FIREBASE_STATUS_INTERVAL_MS) {
    return;
  }

  device->lastStatusUploadMs = millis();
  uint64_t timestamp = getEpochMillis();

  JsonWriter writer;
  object_t obj1, obj2, obj3, obj4, payload;
  writer.create(obj1, "ledState", ledState);
  writer.create(obj2, "timestamp", number_t(timestamp));

  int joinCount = 2;
  if (device->lastFeedbackRaw == 0 || device->lastFeedbackRaw == 1) {
    writer.create(obj3, "raw", number_t(device->lastFeedbackRaw));
    joinCount++;
  }
  if (device->lastFeedbackAdc >= 0) {
    writer.create(obj4, "adc", number_t(device->lastFeedbackAdc));
    joinCount++;
  }

  if (joinCount == 4) {
    writer.join(payload, 4, obj1, obj2, obj3, obj4);
  } else if (joinCount == 3) {
    if (device->lastFeedbackRaw == 0 || device->lastFeedbackRaw == 1) {
      writer.join(payload, 3, obj1, obj2, obj3);
    } else {
      writer.join(payload, 3, obj1, obj2, obj4);
    }
  } else {
    writer.join(payload, 2, obj1, obj2);
  }
  Database.set<object_t>(aClient, getDeviceStatusPath(device->deviceId), payload, firebaseResult);
}

void createBlinkHistoryEntry(DeviceEntry *device) {
  if (!device || !canEnqueue()) {
    return;
  }

  int wifiRssi = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000;

  Values::StringValue deviceIdValue(device->deviceId);
  Values::StringValue ledStateValue("blink");
  Values::StringValue locationValue(device->location);
  Values::StringValue firmwareValue(device->firmware);
  Values::IntegerValue wifiRssiValue(wifiRssi);
  Values::IntegerValue uptimeValue(static_cast<int64_t>(uptimeSeconds));
  Values::TimestampValue eventAtValue(getFirestoreTimestamp());

  Document<Values::Value> doc("deviceId", Values::Value(deviceIdValue));
  doc.add("ledState", Values::Value(ledStateValue));
  doc.add("eventAt", Values::Value(eventAtValue));
  doc.add("location", Values::Value(locationValue));
  doc.add("firmware", Values::Value(firmwareValue));
  doc.add("wifiRSSI", Values::Value(wifiRssiValue));
  doc.add("uptimeSeconds", Values::Value(uptimeValue));

  String docPath = String("projects/cooler-monitor/history/") + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, firebaseResult);
}

bool sendPendingControl(DeviceEntry *device) {
  if (!device || !device->pendingActive) {
    return false;
  }

  if (device->nodeId == 0 || !mesh.isConnected(device->nodeId)) {
    return false;
  }

  if (device->pendingPayload.length() == 0) {
    return false;
  }

  if (debugMeshTx) {
    Serial.print(F("MESH_TX "));
    Serial.print(device->nodeId);
    Serial.print(F(" "));
    Serial.println(device->pendingPayload);
  }
  mesh.sendSingle(device->nodeId, device->pendingPayload);
  device->pendingSentMs = millis();
  return true;
}

void clearPendingControl(DeviceEntry *device) {
  if (!device) {
    return;
  }
  device->pendingActive = false;
  device->pendingMsgId = "";
  device->pendingPayload = "";
  device->pendingSentMs = 0;
  device->pendingRetryCount = 0;
}

void handlePendingControlRetries() {
  unsigned long now = millis();
  for (size_t i = 0; i < deviceCount; ++i) {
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
      sendPendingControl(&device);
    } else {
      if (debugSerial || debugFirebase || debugMeshTx) {
        Serial.printf("ACK timeout for %s\n", device.deviceId.c_str());
      }
      Database.set<number_t>(aClient, getDeviceControlAckedAtPath(device.deviceId), number_t(device.lastRequestedAt), firebaseResult);
      clearPendingControl(&device);
    }
  }
}

void processControlResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  if (pendingControlDeviceId.length() == 0) {
    return;
  }

  DeviceEntry *device = getDeviceById(pendingControlDeviceId);
  pendingControlDeviceId = "";
  if (!device) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  FirebaseJson json(payload);
  FirebaseJsonData data;
  bool hasAny = false;
  int state = 0;
  bool hasState = false;

  if (json.get(data, "state") && data.success) {
    state = data.to<int>();
    hasState = true;
    hasAny = true;
  }

  int pulseMs = 0;
  if (json.get(data, "pulseMs") && data.success) {
    pulseMs = data.to<int>();
    hasAny = true;
  }

  int feedbackMode = 0;
  if (json.get(data, "feedbackMode") && data.success) {
    feedbackMode = data.to<int>();
    hasAny = true;
  }

  int feedbackThreshold = 0;
  if (json.get(data, "feedbackThreshold") && data.success) {
    feedbackThreshold = data.to<int>();
    hasAny = true;
  }

  int feedbackActiveLevel = -1;
  if (json.get(data, "feedbackActiveLevel") && data.success) {
    feedbackActiveLevel = data.to<int>();
    hasAny = true;
  }

  if (!hasAny) {
    return;
  }

  if (device->pendingActive) {
    return;
  }

  int64_t requestedAt = 0;
  bool hasRequestedAt = getJsonInt64(json, "lastRequestedAt", requestedAt);
  if (hasRequestedAt) {
    if (requestedAt <= 0) {
      return;
    }
    if (device->lastRequestedAt == static_cast<uint64_t>(requestedAt)) {
      return;
    }
  } else {
    if (!hasState || state == 0) {
      return;
    }
  }

  FirebaseJson out;
  out.set("type", "control");
  out.set("deviceId", device->deviceId);
  String msgId = createRequestId();
  out.set("msgId", msgId);
  if (hasState) {
    out.set("payload/state", state);
  }
  if (pulseMs > 0) {
    out.set("payload/pulseMs", pulseMs);
  }
  if (feedbackMode == 0 || feedbackMode == 1) {
    out.set("payload/feedbackMode", feedbackMode);
  }
  if (feedbackThreshold > 0) {
    out.set("payload/feedbackThreshold", feedbackThreshold);
  }
  if (feedbackActiveLevel == 0 || feedbackActiveLevel == 1) {
    out.set("payload/feedbackActiveLevel", feedbackActiveLevel);
  }

  String msg;
  out.toString(msg, false);
  if (hasRequestedAt) {
    device->lastRequestedAt = static_cast<uint64_t>(requestedAt);
  }
  device->pendingMsgId = msgId;
  device->pendingPayload = msg;
  device->pendingSentMs = 0;
  device->pendingRetryCount = 0;
  device->pendingActive = true;
  sendPendingControl(device);
}

void pollControlIfDue() {
  if (!canEnqueue() || pendingControlDeviceId.length() > 0) {
    return;
  }

  unsigned long now = millis();
  for (size_t i = 0; i < deviceCount; ++i) {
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
    Database.get(aClient, getDeviceControlPath(device.deviceId), controlResult);
    break;
  }
}

void handleFirebaseTasks() {
  firebaseInitIfReady();
  if (!firebaseInitialized) {
    return;
  }

  app.loop();
  processFirebaseResult(firebaseResult);
  processControlResult(controlResult);

  if (WiFi.status() != WL_CONNECTED) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  for (size_t i = 0; i < deviceCount; ++i) {
    if (devices[i].active && !devices[i].infoSent) {
      publishDeviceInfo(&devices[i]);
    }
  }

  handlePendingControlRetries();
  pollControlIfDue();
}
