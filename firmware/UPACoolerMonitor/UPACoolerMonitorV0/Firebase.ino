void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);
  set_ssl_client_insecure_and_buffer(control_ssl_client);
  controlStreamClient.setSSEFilters("get,put,patch,keep-alive,cancel,auth_revoked");

  initializeApp(aClient, app, getAuth(user_auth), asyncResultHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);
  app.getApp<Firestore::Documents>(Docs);

  firebaseInitialized = true;
  Serial.println(F("Firebase: Initialized"));
}

const char *getLedStateStringForState(FeedbackState state) {
  if (state == FEEDBACK_ON) {
    return "on";
  }
  if (state == FEEDBACK_ERROR) {
    return "blink";
  }
  return "off";
}

bool canEnqueue() {
  return firebaseInitialized && app.ready() && wifiManager.isWiFiConnected() && wifiManager.isInternetConnected() && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
}

void syncFirebase() {
  if (!firebaseInitialized) return;
  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) return;
  if (!app.ready()) return;

  if (statusUpdatePending) {
    if (millis() - statusUpdateQueuedAt < FIREBASE_STATUS_UPDATE_TIMEOUT_MS) {
      return;
    }
    aClient.stopAsync("statusUpdateTask");
    statusUpdatePending = false;
    unsigned long now = millis();
    if (now - lastStatusUpdateErrorLogMs >= FIREBASE_ERROR_LOG_INTERVAL_MS) {
      FirebaseError err = aClient.lastError();
      Firebase.printf("RTDB Abort Error: status update, msg: %s, code: %d\n",
                      err.message().c_str(),
                      err.code());
      lastStatusUpdateErrorLogMs = now;
    }
  }

  if (controlUpdatePending) {
    if (millis() - controlUpdateQueuedAt >= FIREBASE_STATUS_UPDATE_TIMEOUT_MS) {
      aClient.stopAsync("controlUpdateTask");
      controlUpdatePending = false;
      unsigned long now = millis();
      if (now - lastControlUpdateErrorLogMs >= FIREBASE_ERROR_LOG_INTERVAL_MS) {
        FirebaseError err = aClient.lastError();
        Firebase.printf("RTDB Abort Error: control update, msg: %s, code: %d\n",
                        err.message().c_str(),
                        err.code());
        lastControlUpdateErrorLogMs = now;
      }
    }
  }

  bool shouldSync = false;

  if (FIREBASE_CHANGE_DETECT && feedbackState != previousFeedbackState) {
    unsigned long now = millis();
    if (now - lastFirebaseSync >= FIREBASE_MIN_SYNC_INTERVAL_MS) {
      shouldSync = true;
      previousFeedbackState = feedbackState;
    }
  }

  if (millis() - lastFirebaseSync >= FIREBASE_SYNC_INTERVAL_MS) {
    shouldSync = true;
  }

  if (shouldSync) {
    if (!canEnqueue()) return;
    object_t json, ts_obj, o1, o2;
    JsonWriter writer;

    static char pathBuffer[128];
    snprintf(pathBuffer, sizeof(pathBuffer), RTDB_PATH_STATUS, DEVICE_ID);

    writer.create(ts_obj, ".sv", "timestamp");
    writer.create(o1, "ledState", string_t(getLedStateStringForState(feedbackState)));
    writer.create(o2, "timestamp", ts_obj);

    writer.join(json, 2, o1, o2);

    Database.update(aClient, pathBuffer, json, asyncResultHandler, "statusUpdateTask");
    statusUpdatePending = true;
    statusUpdateQueuedAt = millis();
    Serial.println(F("RTDB: status update sent"));

    lastFirebaseSync = millis();
  }
}

String extractJsonStringValue(const String &payload, const String &key) {
  String token = String('"') + key + String('"');
  int keyIndex = payload.indexOf(token);
  if (keyIndex < 0) {
    return "";
  }

  int colonIndex = payload.indexOf(':', keyIndex + token.length());
  if (colonIndex < 0) {
    return "";
  }

  int valueStart = payload.indexOf('"', colonIndex + 1);
  if (valueStart < 0) {
    return "";
  }

  int valueEnd = payload.indexOf('"', valueStart + 1);
  if (valueEnd < 0) {
    return "";
  }

  return payload.substring(valueStart + 1, valueEnd);
}

void updateControlState(const char *payload) {
  String content = String(payload);
  String action = extractJsonStringValue(content, "action");
  String status = extractJsonStringValue(content, "status");
  String requestId = extractJsonStringValue(content, "requestId");

  if (action.length() > 0) {
    controlAction = action;
  }

  if (status.length() > 0) {
    controlStatus = status;
  }

  if (requestId.length() > 0) {
    controlRequestId = requestId;
  }
}

void maybeHandleControlCommand() {
  if (controlAction != "pulse") {
    return;
  }

  if (controlStatus == "done") {
    return;
  }

  if (controlRequestId.length() == 0) {
    return;
  }

  if (controlRequestId == lastControlRequestId) {
    return;
  }

  unsigned long now = millis();
  if (now - lastControlPulseMs < CONTROL_MIN_PULSE_INTERVAL_MS) {
    return;
  }

  startRelayPulse();
  lastControlPulseMs = now;
  lastControlRequestId = controlRequestId;
  controlStatus = "done";

  Serial.print(F("Control: pulse request "));
  Serial.println(controlRequestId);

  object_t json, ts_obj, o1, o2;
  JsonWriter writer;

  static char pathBuffer[128];
  snprintf(pathBuffer, sizeof(pathBuffer), RTDB_PATH_CONTROL, DEVICE_ID);

  writer.create(o1, "status", string_t("done"));
  writer.create(ts_obj, ".sv", "timestamp");
  writer.create(o2, "processedAt", ts_obj);
  writer.join(json, 2, o1, o2);

  Database.update(aClient, pathBuffer, json, asyncResultHandler, "controlUpdateTask");
  controlUpdatePending = true;
  controlUpdateQueuedAt = millis();
  Serial.println(F("RTDB: control update sent"));
}

void handleControlStream(AsyncResult &aResult) {
  if (!aResult.isResult()) {
    return;
  }

  if (aResult.isError()) {
    controlStreamStarted = false;
    unsigned long now = millis();
    if (now - lastControlStreamLogMs >= FIREBASE_STATUS_LOG_INTERVAL_MS) {
      Serial.println(F("Control: stream error, will retry"));
      lastControlStreamLogMs = now;
    }
    return;
  }

  if (!aResult.available()) {
    return;
  }

  RealtimeDatabaseResult &stream = aResult.to<RealtimeDatabaseResult>();
  if (!stream.isStream()) {
    return;
  }

  String path = stream.dataPath();
  if (path == "/" || path.length() == 0) {
    updateControlState(stream.to<const char *>());
  } else if (path == "/action") {
    controlAction = stream.to<String>();
  } else if (path == "/status") {
    controlStatus = stream.to<String>();
  } else if (path == "/requestId") {
    controlRequestId = stream.to<String>();
  }

  maybeHandleControlCommand();
}

void startControlStream() {
  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected() || !firebaseInitialized) return;
  if (!app.ready()) return;
  if (controlStreamStarted) return;

  static char pathBuffer[128];
  snprintf(pathBuffer, sizeof(pathBuffer), RTDB_PATH_CONTROL, DEVICE_ID);

  Database.get(controlStreamClient, pathBuffer, handleControlStream, true, "controlStream");
  controlStreamStarted = true;
  Serial.println(F("Control: stream started"));
}

void asyncResultHandler(AsyncResult &aResult) {
  if (aResult.uid() == "setDeviceInfoTask") {
    if (aResult.isError()) {
      Serial.println(F("Device Info: Send Failed, will retry..."));
      deviceInfoState = INFO_PENDING;
    } else if (aResult.available()) {
      Serial.println(F("Device Info: Sent Successfully"));
      deviceInfoState = INFO_SENT;
    }
  }

  if (!aResult.isResult()) return;

  if (aResult.uid() == "statusUpdateTask") {
    if (aResult.isError() || aResult.available()) {
      statusUpdatePending = false;
    }
  }

  if (aResult.uid() == "controlUpdateTask") {
    if (aResult.isError() || aResult.available()) {
      controlUpdatePending = false;
    }
  }

  if (aResult.uid() == "statusUpdateTask" && aResult.isError()) {
    unsigned long now = millis();
    if (now - lastStatusUpdateErrorLogMs >= FIREBASE_ERROR_LOG_INTERVAL_MS) {
      Firebase.printf("RTDB Error: status update, msg: %s, code: %d\n",
                      aResult.error().message().c_str(),
                      aResult.error().code());
      lastStatusUpdateErrorLogMs = now;
    }
  }

  if (aResult.uid() == "controlUpdateTask" && aResult.isError()) {
    unsigned long now = millis();
    if (now - lastControlUpdateErrorLogMs >= FIREBASE_ERROR_LOG_INTERVAL_MS) {
      Firebase.printf("RTDB Error: control update, msg: %s, code: %d\n",
                      aResult.error().message().c_str(),
                      aResult.error().code());
      lastControlUpdateErrorLogMs = now;
    }
  }

  if (aResult.isError()) {
    unsigned long now = millis();
    if (now - lastFirebaseErrorLogMs >= FIREBASE_ERROR_LOG_INTERVAL_MS) {
      Firebase.printf("Firebase Error: %s, msg: %s, code: %d\n",
                      aResult.uid().c_str(),
                      aResult.error().message().c_str(),
                      aResult.error().code());
      lastFirebaseErrorLogMs = now;
    }
  }

  if (aResult.isEvent()) {
    unsigned long now = millis();
    if (now - lastFirebaseEventLogMs >= FIREBASE_EVENT_LOG_INTERVAL_MS) {
      Firebase.printf("Firebase Event: %s, msg: %s, code: %d\n",
                      aResult.uid().c_str(),
                      aResult.eventLog().message().c_str(),
                      aResult.eventLog().code());
      lastFirebaseEventLogMs = now;
    }
  }

  if (aResult.isDebug()) {
    unsigned long now = millis();
    if (now - lastFirebaseDebugLogMs >= FIREBASE_DEBUG_LOG_INTERVAL_MS) {
      Firebase.printf("Firebase Debug: %s, msg: %s\n",
                      aResult.uid().c_str(),
                      aResult.debug().c_str());
      lastFirebaseDebugLogMs = now;
    }
  }

  if (aResult.available()) {
    unsigned long now = millis();
    if (now - lastFirebaseResultLogMs >= FIREBASE_RESULT_LOG_INTERVAL_MS) {
      Firebase.printf("Firebase Result: %s\n", aResult.uid().c_str());
      lastFirebaseResultLogMs = now;
    }
  }

  if (aResult.uid() == "statusUpdateTask" && aResult.available()) {
    unsigned long now = millis();
    if (now - lastStatusUpdateResultLogMs >= FIREBASE_STATUS_LOG_INTERVAL_MS) {
      Serial.println(F("RTDB: status update ok"));
      lastStatusUpdateResultLogMs = now;
    }
  }

  if (aResult.uid() == "controlUpdateTask" && aResult.available()) {
    unsigned long now = millis();
    if (now - lastControlUpdateResultLogMs >= FIREBASE_STATUS_LOG_INTERVAL_MS) {
      Serial.println(F("RTDB: control update ok"));
      lastControlUpdateResultLogMs = now;
    }
  }
}

void processFirebaseResult() {
  asyncResultHandler(firebaseResult);
}

void processFirestoreResult() {
  asyncResultHandler(firestoreResult);
}

void setDeviceInfo() {
  if (!canEnqueue()) return;

  if (deviceInfoState == INFO_SENT) return;

  unsigned long now = millis();

  if (deviceInfoState == INFO_SENDING) {
    if (now - lastDeviceInfoAttempt > DEVICE_INFO_TIMEOUT_MS) {
      deviceInfoState = INFO_PENDING;
    } else {
      return;
    }
  }

  if (deviceInfoState == INFO_PENDING) {
    if (now - lastDeviceInfoAttempt < DEVICE_INFO_RETRY_MS && lastDeviceInfoAttempt != 0) {
      return;
    }

    lastDeviceInfoAttempt = now;
    deviceInfoState = INFO_SENDING;

    object_t json, o1, o2, o3;
    JsonWriter writer;

    static char pathBuffer[128];
    snprintf(pathBuffer, sizeof(pathBuffer), RTDB_PATH_INFO, DEVICE_ID);

    writer.create(o1, "name", string_t(DEVICE_NAME));
    writer.create(o2, "location", string_t(DEVICE_LOCATION));
    writer.create(o3, "firmware", string_t(FIRMWARE_VERSION));

    writer.join(json, 3, o1, o2, o3);

    Database.set<object_t>(aClient, pathBuffer, json, asyncResultHandler, "setDeviceInfoTask");
    Serial.println(F("Device Info: Sending..."));
  }
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > MAX_TIMESTAMP_SEC) {
    sec = MAX_TIMESTAMP_SEC;
  }

  if (nano > MAX_TIMESTAMP_NANO) {
    nano = MAX_TIMESTAMP_NANO;
  }

  time_t now = sec;
  struct tm ts = *gmtime(&now);
  char buf[TIMESTAMP_BUF_SIZE];

  String format = TIMESTAMP_FORMAT;

  if (nano > 0) {
    String fraction = String(double(nano) / NANOS_PER_SEC, 9);
    fraction.remove(0, 1);
    format += fraction;
  }
  format += "Z";

  strftime(buf, sizeof(buf), format.c_str(), &ts);
  return buf;
}

bool sendHistoryEvent(FeedbackState state) {
  if (!canEnqueue()) return false;
  if (!timeSynced) return false;

  time_t now = time(nullptr);
  if (now <= 0) return false;

  Values::StringValue deviceIdValue(DEVICE_ID);
  Values::StringValue ledStateValue(getLedStateStringForState(state));
  Values::IntegerValue wifiValue(WiFi.RSSI());
  Values::IntegerValue uptimeValue((int)(millis() / MS_PER_SEC));
  Values::StringValue locationValue(DEVICE_LOCATION);
  Values::StringValue firmwareValue(FIRMWARE_VERSION);
  Values::TimestampValue tsValue(getTimestampString(now, 0));

  Document<Values::Value> doc("deviceId", Values::Value(deviceIdValue));
  doc.add("ledState", Values::Value(ledStateValue))
    .add("wifiRSSI", Values::Value(wifiValue))
    .add("uptimeSeconds", Values::Value(uptimeValue))
    .add("location", Values::Value(locationValue))
    .add("firmware", Values::Value(firmwareValue))
    .add("eventAt", Values::Value(tsValue));

  String documentPath = FIRESTORE_COLLECTION_HISTORY;
  Docs.createDocument(
    aClient,
    Firestore::Parent(FIREBASE_PROJECT_ID),
    documentPath,
    DocumentMask(),
    doc,
    firestoreResult);
  return true;
}
