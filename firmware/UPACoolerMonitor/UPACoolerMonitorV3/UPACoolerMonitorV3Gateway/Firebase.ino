String getDeviceBasePath(const String& deviceId) {
  return String("/projects/UPACoolerMonitor/devices/") + deviceId;
}

String getDeviceStatusPath(const String& deviceId) {
  return getDeviceBasePath(deviceId) + "/status";
}

String getDeviceInfoPath(const String& deviceId) {
  return getDeviceBasePath(deviceId) + "/info";
}

String getDeviceControlPath(const String& deviceId) {
  return getDeviceBasePath(deviceId) + "/control";
}

String getDeviceControlStatePath(const String& deviceId) {
  return getDeviceControlPath(deviceId) + "/state";
}

void setupWiFiManager(bool provisioning) {
  wifiConfig.apName = WIFI_AP_NAME;
  wifiConfig.apPassword = WIFI_AP_PASSWORD;
  wifiConfig.internetCheckIntervalMs = 5000;
  wifiConfig.maxDisconnectMsBeforePortal = 60000;
  wifiConfig.configPortalTimeoutSec = 0;
  wifiConfig.portalTimeoutAction = PORTAL_RETRY_ONLY;
  wifiConfig.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  wifiConfig.offlineTimeoutAction = OFFLINE_RETRY_ONLY;
  wifiConfig.forceWiFiStaMode = provisioning;
  wifiConfig.enableAutoRetry = false;
  wifiConfig.enableAutoConnect = false;
  wifiConfig.startPortalOnDisconnect = false;
  wifiConfig.startPortalOnOffline = false;
  wifiConfig.startPortalOnDemandOnly = true;
  wifiConfig.autoStartPortalOnBegin = provisioning;
  wifiConfig.enableConfigPortal = true;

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
  wifiManager.onConfigModeStartFailed([]() {
    Serial.println("Config portal start failed");
  });
  wifiManager.onConfigModeTimeout([]() {
    Serial.println("Config portal timeout");
  });

  wifiManager.begin(wifiConfig);
}

void runWiFiManager() {
  wifiManager.loop();
}

void processFirebaseResult(AsyncResult& aResult) {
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
  writer.create(obj1, "name", TARGET_DEVICE_NAME);
  writer.create(obj2, "location", TARGET_DEVICE_LOCATION);
  writer.create(obj3, "firmware", TARGET_DEVICE_FIRMWARE);
  writer.join(payload, 3, obj1, obj2, obj3);

  Database.set<object_t>(aClient, getDeviceInfoPath(TARGET_DEVICE_ID), payload, firebaseResult);
  infoSent = true;
}

void publishDeviceStatus(const String& deviceId, const String& ledState) {
  if (deviceId != TARGET_DEVICE_ID) {
    return;
  }

  if (!canEnqueue()) {
    return;
  }

  uint64_t timestamp = getEpochMillis();

  JsonWriter writer;
  object_t obj1, obj2, payload;
  writer.create(obj1, "ledState", ledState);
  writer.create(obj2, "timestamp", number_t(timestamp));
  writer.join(payload, 2, obj1, obj2);

  Database.set<object_t>(aClient, getDeviceStatusPath(deviceId), payload, firebaseResult);
}

void processControlResult(AsyncResult& aResult) {
  if (!aResult.available()) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  FirebaseJson json(payload);
  FirebaseJsonData data;
  bool shouldSend = false;
  bool hasState = false;
  int state = 0;
  JsonDocument controlData;

  if (json.get(data, "state") && data.success) {
    state = data.to<int>();
    hasState = true;
    controlData["state"] = state;
    shouldSend = true;
  }

  if (json.get(data, "pulseMs") && data.success) {
    int value = data.to<int>();
    if (value > 0) {
      uint16_t nextPulseMs = value > RELAY_PULSE_MAX_MS
                               ? RELAY_PULSE_MAX_MS
                               : static_cast<uint16_t>(value);
      controlData["pulseMs"] = nextPulseMs;
      shouldSend = true;
    }
  }

  if (json.get(data, "feedbackMode") && data.success) {
    int value = data.to<int>();
    if (value == FEEDBACK_MODE_DIGITAL || value == FEEDBACK_MODE_ANALOG) {
      controlData["feedbackMode"] = static_cast<uint8_t>(value);
      shouldSend = true;
    }
  }

  if (json.get(data, "feedbackThreshold") && data.success) {
    int value = data.to<int>();
    if (value > 0) {
      uint16_t nextThreshold = value > FEEDBACK_THRESHOLD_MAX
                                 ? FEEDBACK_THRESHOLD_MAX
                                 : static_cast<uint16_t>(value);
      controlData["feedbackThreshold"] = nextThreshold;
      shouldSend = true;
    }
  }

  if (shouldSend && targetNodeId != 0) {
    mesh.send(targetNodeId, MsgType::Control, controlData);
  }

  if (hasState) {
    unsigned long now = millis();
    if (state == 1) {
      if (lastControlState != 1 && targetNodeId != 0) {
        lastControlTriggerMs = now;
        Database.set<int>(aClient, getDeviceControlStatePath(TARGET_DEVICE_ID), 0, firebaseResult);
        lastControlState = 1;
      } else if (lastControlTriggerMs > 0 && now - lastControlTriggerMs >= FIREBASE_CONTROL_RESET_MS) {
        Database.set<int>(aClient, getDeviceControlStatePath(TARGET_DEVICE_ID), 0, firebaseResult);
        lastControlTriggerMs = 0;
      }
    } else {
      lastControlTriggerMs = 0;
      lastControlState = state;
    }
  }
}

void pollControlIfDue() {
  if (!canEnqueue()) {
    return;
  }

  if (millis() - lastControlPollMs < FIREBASE_CONTROL_POLL_MS) {
    return;
  }

  lastControlPollMs = millis();
  Database.get(aClient, getDeviceControlPath(TARGET_DEVICE_ID), controlResult);
}

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}

void createBlinkHistoryEntry(const String& deviceId) {
  if (deviceId != TARGET_DEVICE_ID) {
    return;
  }

  if (!canEnqueue()) {
    return;
  }

  int wifiRssi = wifiManager.isWiFiConnected() ? wifiManager.getRSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000;

  Values::StringValue deviceIdValue(deviceId);
  Values::StringValue ledStateValue("blink");
  Values::StringValue locationValue(TARGET_DEVICE_LOCATION);
  Values::StringValue firmwareValue(TARGET_DEVICE_FIRMWARE);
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

void logBlinkHistoryIfNeeded(const String& deviceId, const String& currentState) {
  if (currentState == "blink" && lastLedState != "blink") {
    createBlinkHistoryEntry(deviceId);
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

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  publishDeviceInfoOnce();
  pollControlIfDue();
}
