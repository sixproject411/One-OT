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
  struct tm ts = *localtime(&now);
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
  if (!canEnqueue()) {
    return;
  }

  int wifiRssi = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000UL;

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(deviceId)));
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

  String docPath = String("projects/tray-watcher/history/") + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, fbResult);
}

void createResetHistoryEntry(const String &deviceId, uint8_t resetReason, uint32_t bootCount) {
  if (!canEnqueue()) {
    return;
  }

  uint32_t uptimeSeconds = millis() / 1000UL;

  Document<Values::Value> doc("type", Values::Value(Values::StringValue("reset")));
  doc.add("deviceId", Values::Value(Values::StringValue(deviceId)));
  doc.add("rr", Values::Value(Values::IntegerValue(static_cast<int64_t>(resetReason))));
  doc.add("b", Values::Value(Values::IntegerValue(static_cast<int64_t>(bootCount))));
  doc.add("uptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(uptimeSeconds))));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));

  String docPath = String("projects/tray-watcher/history/") + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, fbResult);
}

void processResult(AsyncResult &r) {
  if (!r.isResult()) return;
  if (r.isError()) {
    Serial.printf("FB ERR %s: %s\n", r.uid().c_str(), r.error().message().c_str());
  }
}

bool canEnqueue() {
  return fbInitialized && app.ready() && WiFi.status() == WL_CONNECTED && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
}

void initFirebase() {
  if (fbInitialized) return;
  if (WiFi.status() != WL_CONNECTED) return;

  Serial.println("FB init...");
  set_ssl_client_insecure_and_buffer(ssl_client);
  initializeApp(aClient, app, getAuth(userAuth), authHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  app.getApp<Firestore::Documents>(Docs);
  Database.url(FIREBASE_DATABASE_URL);
  fbInitialized = true;
  Serial.println("FB init OK");
}

void handleFirebaseTasks() {
  initFirebase();
  if (!fbInitialized) {
    return;
  }

  app.loop();
  processResult(fbResult);
  processResult(controlResult);
  processControlResult(controlResult);

  if (WiFi.status() != WL_CONNECTED) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  handlePendingControlRetries();
  pollControlIfDue();
}
