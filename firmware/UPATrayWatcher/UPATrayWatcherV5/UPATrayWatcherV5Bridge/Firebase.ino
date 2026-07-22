void authHandler(AsyncResult &r) {
  auth_debug_print(r);
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f) {
    sec = 0x3afff4417f;
  }

  if (nano > 0x3b9ac9ff) {
    nano = 0x3b9ac9ff;
  }

  time_t now = static_cast<time_t>(sec);
  struct tm ts = *gmtime(&now);
  char buf[80];
  String format = "%Y-%m-%dT%H:%M:%S";

  if (nano > 0) {
    String fraction = String(double(nano) / 1000000000.0f, 9);
    fraction.remove(0, 1);
    format += fraction;
  }

  format += "Z";
  strftime(buf, sizeof(buf), format.c_str(), &ts);
  return buf;
}

void ensureTimeReady() {
  if (timeReady) {
    return;
  }

  uint32_t ts = get_ntp_time();
  if (ts > 0) {
    setenv("TZ", "GMT0", 1);
    tzset();
    timeReady = true;
  }
}

String getFirestoreTimestamp() {
  time_t now = time(nullptr);
  if (now < 100000) {
    ensureTimeReady();
    now = time(nullptr);
  }
  return getTimestampString(static_cast<uint64_t>(now), 0);
}

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}

String getGatewayPath() {
  return "/projects/UPATrayWatcher/gateways/" + bridgeDevId;
}

String getBridgeCommandsPath() {
  return getGatewayPath() + "/commands";
}

String getBridgeStatusPath() {
  return getGatewayPath() + "/status";
}

String getBridgeResetHistoryPrefsAckedAtPath() {
  return getBridgeCommandsPath() + "/resetHistoryPrefsAckedAt";
}

String getBridgeRebootAckedAtPath() {
  return getBridgeCommandsPath() + "/bridgeRebootAckedAt";
}

String getResetBootCountPrefKey(const String &deviceId) {
  String key = "b_" + deviceId;
  if (key.length() > 15) {
    key = key.substring(0, 15);
  }
  return key;
}

uint32_t loadLoggedBootCount(const String &deviceId) {
  bridgePrefs.begin("upa-reset", true);
  uint32_t value = bridgePrefs.getULong(getResetBootCountPrefKey(deviceId).c_str(), 0UL);
  bridgePrefs.end();
  return value;
}

void saveLoggedBootCount(const String &deviceId, uint32_t bootCount) {
  bridgePrefs.begin("upa-reset", false);
  bridgePrefs.putULong(getResetBootCountPrefKey(deviceId).c_str(), bootCount);
  bridgePrefs.end();
}

DeviceAlarmState *getOrCreateDeviceAlarmState(const String &deviceId) {
  for (size_t i = 0; i < deviceAlarmStateCount; i++) {
    if (deviceAlarmStates[i].deviceId == deviceId) {
      return &deviceAlarmStates[i];
    }
  }

  if (deviceAlarmStateCount >= FIREBASE_ASYNC_QUEUE_LIMIT) {
    return nullptr;
  }

  DeviceAlarmState &nextState = deviceAlarmStates[deviceAlarmStateCount++];
  nextState.deviceId = deviceId;
  nextState.lastAlarm = 0;
  nextState.lastLoggedBootCount = loadLoggedBootCount(deviceId);
  return &nextState;
}

void createAlarmHistoryEntry(const String &deviceId, uint8_t alarmValue, int64_t slot1Timer, int64_t slot2Timer, float temperature, float humidity) {
  if (!canEnqueueFirestore()) {
    return;
  }

  int wifiRssi = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000UL;

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(deviceId)));
  doc.add("gatewayId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("al", Values::Value(Values::IntegerValue(static_cast<int64_t>(alarmValue))));
  doc.add("s1t", Values::Value(Values::IntegerValue(slot1Timer)));
  doc.add("s2t", Values::Value(Values::IntegerValue(slot2Timer)));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));
  doc.add("wifiRSSI", Values::Value(Values::IntegerValue(static_cast<int64_t>(wifiRssi))));
  doc.add("uptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(uptimeSeconds))));

  if (!isnan(temperature) && !isinf(temperature)) {
    doc.add("t", Values::Value(Values::DoubleValue(static_cast<double>(temperature))));
  }

  if (!isnan(humidity) && !isinf(humidity)) {
    doc.add("h", Values::Value(Values::DoubleValue(static_cast<double>(humidity))));
  }

  String docPath = String("projects/") + FIRESTORE_PROJECT_PREFIX + "/alarmHistory/" + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, processResult, "alarmHistory");
}

void createResetHistoryEntry(const String &deviceId, uint8_t resetReason, uint32_t bootCount) {
  if (!canEnqueueFirestore()) {
    return;
  }

  uint32_t uptimeSeconds = millis() / 1000UL;

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(deviceId)));
  doc.add("gatewayId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("rr", Values::Value(Values::IntegerValue(static_cast<int64_t>(resetReason))));
  doc.add("b", Values::Value(Values::IntegerValue(static_cast<int64_t>(bootCount))));
  doc.add("uptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(uptimeSeconds))));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));

  String docPath = String("projects/") + FIRESTORE_PROJECT_PREFIX + "/resetHistory/" + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, processResult, "resetHistory");
}

bool createBridgeResetHistoryEntry() {
  if (!canEnqueueFirestore()) {
    return false;
  }

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("gatewayId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("rr", Values::Value(Values::IntegerValue(static_cast<int64_t>(lastResetReason))));
  doc.add("b", Values::Value(Values::IntegerValue(static_cast<int64_t>(bridgeBootCount))));
  doc.add("uptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(millis() / 1000UL))));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));

  String docPath = String("projects/") + FIRESTORE_PROJECT_PREFIX + "/resetHistory/" + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, processResult, "bridgeResetHistory");
  return true;
}

void createCrashLogEntry(const String &deviceId, FirebaseJson &payload) {
  if (!canEnqueueFirestore()) {
    return;
  }

  FirebaseJsonData data;
  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(deviceId)));
  doc.add("gatewayId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));
  doc.add("bridgeUptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(millis() / 1000UL))));

  if (payload.get(data, "b") && data.success) doc.add("b", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "prevB") && data.success) doc.add("prevB", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "rr") && data.success) doc.add("rr", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "upMs") && data.success) doc.add("uptimeMs", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "fh") && data.success) doc.add("freeHeap", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "mfh") && data.success) doc.add("minFreeHeap", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "core") && data.success) doc.add("core", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "pc") && data.success) doc.add("programCounter", Values::Value(Values::IntegerValue(data.to<int64_t>())));
  if (payload.get(data, "bt") && data.success) doc.add("backtrace", Values::Value(Values::StringValue(data.to<String>())));
  if (payload.get(data, "reason") && data.success) doc.add("reason", Values::Value(Values::StringValue(data.to<String>())));
  if (payload.get(data, "btCorrupt") && data.success) doc.add("backtraceCorrupt", Values::Value(Values::BooleanValue(data.to<bool>())));
  if (payload.get(data, "btContinues") && data.success) doc.add("backtraceContinues", Values::Value(Values::BooleanValue(data.to<bool>())));

  String docPath = String("projects/") + FIRESTORE_PROJECT_PREFIX + "/crashLog/" + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, processResult, "crashLog");
}

bool createBridgeCrashLogEntry(const String &backtrace) {
  if (!canEnqueueFirestore()) {
    return false;
  }

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("gatewayId", Values::Value(Values::StringValue(bridgeDevId)));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));
  doc.add("b", Values::Value(Values::IntegerValue(static_cast<int64_t>(bridgeBootCount))));
  doc.add("prevB", Values::Value(Values::IntegerValue(static_cast<int64_t>(previousCrashContext.bootCount))));
  doc.add("rr", Values::Value(Values::IntegerValue(static_cast<int64_t>(lastResetReason))));
  doc.add("uptimeMs", Values::Value(Values::IntegerValue(static_cast<int64_t>(previousCrashContext.uptimeMs))));
  doc.add("freeHeap", Values::Value(Values::IntegerValue(static_cast<int64_t>(previousCrashContext.freeHeap))));
  doc.add("minFreeHeap", Values::Value(Values::IntegerValue(static_cast<int64_t>(previousCrashContext.minFreeHeap))));
  doc.add("core", Values::Value(Values::IntegerValue(static_cast<int64_t>(previousCrashContext.core))));
  doc.add("programCounter", Values::Value(Values::IntegerValue(static_cast<int64_t>(previousCrashContext.pc))));
  doc.add("backtrace", Values::Value(Values::StringValue(backtrace)));
  doc.add("reason", Values::Value(Values::StringValue(previousCrashContext.reason)));
  doc.add("backtraceCorrupt", Values::Value(Values::BooleanValue(previousCrashContext.backtraceCorrupt)));
  doc.add("backtraceContinues", Values::Value(Values::BooleanValue(previousCrashContext.backtraceContinues)));

  String docPath = String("projects/") + FIRESTORE_PROJECT_PREFIX + "/crashLog/" + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, processResult, "bridgeCrashLog");
  return true;
}

void processResult(AsyncResult &r) {
  if (!r.isResult()) return;
  if (r.isError()) {
    if (strcmp(r.error().message().c_str(), "operation was cancelled") == 0) {
      return;
    }
    Serial.printf("FB: status: error| uid: %s| msg: %s\n", r.uid().c_str(), r.error().message().c_str());
  }
}

void processBridgeCommandResult(AsyncResult &r) {
  if (!r.available()) {
    return;
  }

  String payload = r.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  FirebaseJson json(payload);
  FirebaseJsonData data;

  if (json.get(data, "resetHistoryPrefsRequestedAt") && data.success) {
    int64_t requestedAt = data.to<int64_t>();
    if (requestedAt > 0 && static_cast<uint64_t>(requestedAt) > lastBridgeHistoryResetAckedAt) {
      bridgePrefs.begin("upa-reset", false);
      bridgePrefs.clear();
      bridgePrefs.end();

      for (size_t i = 0; i < deviceAlarmStateCount; i++) {
        deviceAlarmStates[i].lastLoggedBootCount = 0;
      }

      lastBridgeHistoryResetAckedAt = static_cast<uint64_t>(requestedAt);
      if (canEnqueueRtdb()) {
        Database.set<number_t>(aClient, getBridgeResetHistoryPrefsAckedAtPath(), number_t(lastBridgeHistoryResetAckedAt), processResult, "bridgeResetAck");
      }
      Serial.printf("CACHE: scope: bridge reset| requestedAt: %llu| status: acked\n", lastBridgeHistoryResetAckedAt);
    }
  }

  if (json.get(data, "bridgeRebootAckedAt") && data.success) {
    int64_t ackedAt = data.to<int64_t>();
    if (ackedAt > 0 && static_cast<uint64_t>(ackedAt) > lastBridgeRebootAckedAt) {
      lastBridgeRebootAckedAt = static_cast<uint64_t>(ackedAt);
    }
  }

  if (json.get(data, "bridgeRebootRequestedAt") && data.success) {
    int64_t requestedAt = data.to<int64_t>();
    if (requestedAt > 0 && static_cast<uint64_t>(requestedAt) > lastBridgeRebootAckedAt) {
      lastBridgeRebootAckedAt = static_cast<uint64_t>(requestedAt);
      if (canEnqueueRtdb()) {
        Database.set<number_t>(aClient, getBridgeRebootAckedAtPath(), number_t(lastBridgeRebootAckedAt), processResult, "bridgeRebootAck");
      }
      Serial.printf("CMD: bridge reboot| requestedAt: %llu| status: restarting\n", lastBridgeRebootAckedAt);
      delay(1000);
      ESP.restart();
    }
  }
}

void pollBridgeCommandsIfDue() {
  if (!canEnqueueRtdb()) {
    return;
  }

  unsigned long now = millis();
  if (now - lastBridgeCommandPollMs < FIREBASE_CONTROL_POLL_MS) {
    return;
  }

  lastBridgeCommandPollMs = now;
  Database.get(aClient, getBridgeCommandsPath(), bridgeCommandResult);
}

void reportBridgeStatusIfDue() {
  static unsigned long lastBridgeStatusReportMs = 0;
  unsigned long now = millis();

  if (now - lastBridgeStatusReportMs < BRIDGE_STATUS_REPORT_MS) {
    return;
  }

  if (!canEnqueueRtdb()) {
    return;
  }

  lastBridgeStatusReportMs = now;

  String json;
  json.reserve(256);
  json += "{\"online\":true";
  json += ",\"up\":";
  json += static_cast<unsigned long>(millis() / 1000UL);
  json += ",\"rssi\":";
  json += WiFi.RSSI();
  json += ",\"fh\":";
  json += ESP.getFreeHeap();
  json += ",\"mfh\":";
  json += ESP.getMinFreeHeap();
  json += ",\"ip\":\"";
  json += WiFi.localIP().toString();
  json += "\",\"fw\":\"UPATrayWatcherV5Bridge\"";
  json += ",\"ntp\":";
  json += timeReady ? "true" : "false";
  json += ",\"nodes\":";
  json += static_cast<unsigned int>(deviceCount);
  json += ",\"prefix\":\"";
  json += meshPrefix;
  json += "\",\"port\":";
  json += meshPort;
  json += ",\"chan\":";
  json += meshChannel;
  json += ",\"ts\":{\".sv\":\"timestamp\"}}";

  Database.set<object_t>(aClient, getBridgeStatusPath(), object_t(json), processResult, "bridgeStatus");
}

bool isFirebaseReady() {
  return fbInitialized && app.ready() && WiFi.status() == WL_CONNECTED;
}

bool canEnqueueRtdb() {
  return isFirebaseReady() && aClient.taskCount() < FIREBASE_RTDB_QUEUE_THRESHOLD;
}

bool canEnqueueFirestore() {
  return isFirebaseReady() && aClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

void initFirebase() {
  if (fbInitialized) return;
  if (WiFi.status() != WL_CONNECTED) return;

  Serial.println("FB: init: start| stage: auth");
  set_ssl_client_insecure_and_buffer(ssl_client);
  initializeApp(aClient, app, getAuth(userAuth), authHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  app.getApp<Firestore::Documents>(Docs);
  Database.url(FIREBASE_DATABASE_URL);
  fbInitialized = true;
  Serial.println("FB: init: ok| stage: ready");
}

void handleFirebaseTasks() {
  initFirebase();
  if (!fbInitialized) {
    return;
  }

  app.loop();
  processResult(controlResult);
  processResult(bridgeCommandResult);
  processControlResult(controlResult);
  processBridgeCommandResult(bridgeCommandResult);

  if (WiFi.status() != WL_CONNECTED) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  handlePendingControlRetries();
  pollControlIfDue();
  pollBridgeCommandsIfDue();
  reportBridgeStatusIfDue();
  if (bridgeResetHistoryPending) {
    const bool enqueued = createBridgeResetHistoryEntry();
    bridgeResetHistoryPending = false;
    Serial.printf("FB: bridge reset| status: %s| queue: %u\n", enqueued ? "queued" : "skip", aClient.taskCount());
  }
  sendPendingCrashContextIfDue();
}
