String getDeviceBasePath() {
  return String("/projects/UPACoolerMonitor/devices/") + DEVICE_ID;
}

String getDeviceStatusPath() {
  return getDeviceBasePath() + "/status";
}

String getDeviceInfoPath() {
  return getDeviceBasePath() + "/info";
}

String getDeviceControlPath() {
  return getDeviceBasePath() + "/control";
}

String getDeviceControlStatePath() {
  return getDeviceControlPath() + "/state";
}

String getDeviceControlPulsePath() {
  return getDeviceControlPath() + "/pulseMs";
}

String getDeviceControlFeedbackModePath() {
  return getDeviceControlPath() + "/feedbackMode";
}

String getDeviceControlFeedbackThresholdPath() {
  return getDeviceControlPath() + "/feedbackThreshold";
}

String getLedStateString() {
  if (feedbackState == FEEDBACK_ERROR) {
    return "blink";
  }
  if (feedbackState == FEEDBACK_ON) {
    return "on";
  }
  return "off";
}

void setupWiFiManager() {
  wifiConfig.apName = WIFI_AP_NAME;
  wifiConfig.apPassword = WIFI_AP_PASSWORD;
  wifiConfig.internetCheckIntervalMs = 5000;
  wifiConfig.maxDisconnectMsBeforePortal = 60000;
  wifiConfig.portalTimeoutAction = PORTAL_RETRY_ONLY;
  wifiConfig.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  wifiConfig.offlineTimeoutAction = OFFLINE_RETRY_ONLY;

  wifiManager.onWiFiConnect([]() {
    Serial.println("WiFi connected");
  });
  wifiManager.onWiFiDisconnect([]() {
    Serial.println("WiFi disconnected");
  });
  wifiManager.onInternetAvailable([]() {
    Serial.println("Internet available");
  });
  wifiManager.onInternetLost([]() {
    Serial.println("Internet lost");
  });
  wifiManager.onConfigModeStart([](String ssid) {
    Serial.println(String("Config portal: ") + ssid);
  });
  wifiManager.onConfigModeEnd([]() {
    Serial.println("Config portal closed");
  });

  wifiManager.begin(wifiConfig);
}

void runWiFiManager() {
  wifiManager.loop();
}

void processFirebaseResult(AsyncResult &aResult) {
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
  return app.ready() && wifiManager.isWiFiConnected() && wifiManager.isInternetConnected() && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f) {
    sec = 0x3afff4417f;
  }

  if (nano > 0x3b9ac9ff) {
    nano = 0x3b9ac9ff;
  }

  time_t now;
  struct tm ts;
  char buf[80];
  now = sec;
  ts = *localtime(&now);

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

uint64_t getEpochMillis() {
  time_t now = time(nullptr);
  if (now < 100000) {
    ensureTimeReady();
    now = time(nullptr);
    if (now < 100000) {
      return millis();
    }
  }
  return static_cast<uint64_t>(now) * 1000 + (millis() % 1000);
}

void firebaseInitIfReady() {
  if (firebaseInitialized) {
    return;
  }

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) {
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

void publishDeviceInfoOnce() {
  if (infoSent || !canEnqueue()) {
    return;
  }

  JsonWriter writer;
  object_t obj1, obj2, obj3, payload;
  writer.create(obj1, "name", DEVICE_NAME);
  writer.create(obj2, "location", DEVICE_LOCATION);
  writer.create(obj3, "firmware", DEVICE_FIRMWARE);
  writer.join(payload, 3, obj1, obj2, obj3);

  Database.set<object_t>(aClient, getDeviceInfoPath(), payload, firebaseResult);
  infoSent = true;
}

void publishDeviceStatusIfDue() {
  if (!canEnqueue()) {
    return;
  }

  if (millis() - lastStatusUploadMs < FIREBASE_STATUS_INTERVAL_MS) {
    return;
  }

  lastStatusUploadMs = millis();

  String ledState = getLedStateString();
  uint64_t timestamp = getEpochMillis();

  JsonWriter writer;
  object_t obj1, obj2, payload;
  writer.create(obj1, "ledState", ledState);
  writer.create(obj2, "timestamp", number_t(timestamp));
  writer.join(payload, 2, obj1, obj2);

  Database.set<object_t>(aClient, getDeviceStatusPath(), payload, firebaseResult);
}

void processControlResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  int state = aResult.to<RealtimeDatabaseResult>().to<int>();
  unsigned long now = millis();
  if (state == 1) {
    if (lastControlState != 1) {
      startRelayPulse();
      lastControlTriggerMs = now;
      Database.set<int>(aClient, getDeviceControlStatePath(), 0, firebaseResult);
    } else if (lastControlTriggerMs > 0 && now - lastControlTriggerMs >= FIREBASE_CONTROL_RESET_MS) {
      Database.set<int>(aClient, getDeviceControlStatePath(), 0, firebaseResult);
      lastControlTriggerMs = 0;
    }
  } else {
    lastControlTriggerMs = 0;
  }
  lastControlState = state;
}

void processPulseResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  int value = aResult.to<RealtimeDatabaseResult>().to<int>();
  if (value <= 0) {
    return;
  }

  uint16_t nextPulseMs = RELAY_PULSE_DEFAULT_MS;
  if (value > RELAY_PULSE_MAX_MS) {
    nextPulseMs = RELAY_PULSE_MAX_MS;
  } else {
    nextPulseMs = static_cast<uint16_t>(value);
  }

  if (nextPulseMs == relayPulseMs) {
    return;
  }

  relayPulseMs = nextPulseMs;
  preferences.putUShort("pulseMs", relayPulseMs);
}

void processFeedbackModeResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  int value = aResult.to<RealtimeDatabaseResult>().to<int>();
  if (value != FEEDBACK_MODE_DIGITAL && value != FEEDBACK_MODE_ANALOG) {
    return;
  }

  uint8_t nextMode = static_cast<uint8_t>(value);
  if (nextMode == feedbackMode) {
    return;
  }

  feedbackMode = nextMode;
  preferences.putUChar("fbMode", feedbackMode);
}

void processFeedbackThresholdResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  int value = aResult.to<RealtimeDatabaseResult>().to<int>();
  if (value <= 0) {
    return;
  }

  uint16_t nextThreshold = FEEDBACK_THRESHOLD_DEFAULT;
  if (value > FEEDBACK_THRESHOLD_MAX) {
    nextThreshold = FEEDBACK_THRESHOLD_MAX;
  } else {
    nextThreshold = static_cast<uint16_t>(value);
  }

  if (nextThreshold == feedbackThreshold) {
    return;
  }

  feedbackThreshold = nextThreshold;
  preferences.putUShort("fbTh", feedbackThreshold);
}

void pollControlIfDue() {
  if (!canEnqueue()) {
    return;
  }

  if (millis() - lastControlPollMs < FIREBASE_CONTROL_POLL_MS) {
    return;
  }

  lastControlPollMs = millis();
  Database.get(aClient, getDeviceControlStatePath(), controlResult);
}

void pollSettingsIfDue() {
  if (!canEnqueue()) {
    return;
  }

  if (millis() - lastSettingsPollMs < FIREBASE_CONTROL_POLL_MS) {
    return;
  }

  lastSettingsPollMs = millis();
  Database.get(aClient, getDeviceControlPulsePath(), pulseResult);
  Database.get(aClient, getDeviceControlFeedbackModePath(), feedbackModeResult);
  Database.get(aClient, getDeviceControlFeedbackThresholdPath(), feedbackThresholdResult);
}

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}

void createBlinkHistoryEntry() {
  if (!canEnqueue()) {
    return;
  }

  int wifiRssi = wifiManager.isWiFiConnected() ? wifiManager.getRSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000;

  Values::StringValue deviceIdValue(DEVICE_ID);
  Values::StringValue ledStateValue("blink");
  Values::StringValue locationValue(DEVICE_LOCATION);
  Values::StringValue firmwareValue(DEVICE_FIRMWARE);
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

void logBlinkHistoryIfNeeded() {
  String currentState = getLedStateString();
  if (currentState == "blink" && lastLedState != "blink") {
    createBlinkHistoryEntry();
  }
  lastLedState = currentState;
}

void handleFirebaseTasks() {
  firebaseInitIfReady();
  if (!firebaseInitialized) {
    return;
  }

  app.loop();
  processFirebaseResult(firebaseResult);
  processControlResult(controlResult);
  processPulseResult(pulseResult);
  processFeedbackModeResult(feedbackModeResult);
  processFeedbackThresholdResult(feedbackThresholdResult);

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  publishDeviceInfoOnce();
  publishDeviceStatusIfDue();
  pollControlIfDue();
  pollSettingsIfDue();
  logBlinkHistoryIfNeeded();
}
