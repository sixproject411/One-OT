void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  initializeApp(aClient, app, getAuth(user_auth), asyncResultHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);
  app.getApp<Firestore::Documents>(Docs);

  firebaseInitialized = true;
  Serial.println(F("Firebase: Initialized"));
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

  bool shouldSync = false;

  if (FIREBASE_CHANGE_DETECT && currentLevel != previousAlarmLevel) {
    unsigned long now = millis();
    if (now - lastFirebaseSync >= FIREBASE_MIN_SYNC_INTERVAL_MS) {
      shouldSync = true;
      previousAlarmLevel = currentLevel;
    }
  }

  if (millis() - lastFirebaseSync >= FIREBASE_SYNC_INTERVAL_MS) {
    shouldSync = true;
  }

  if (shouldSync) {
    if (!canEnqueue()) return;
    object_t json, ts_obj, o1, o2, o3, o4, o5;
    JsonWriter writer;

    static char pathBuffer[128];
    snprintf(pathBuffer, sizeof(pathBuffer), RTDB_PATH_STATUS, DEVICE_ID);

    writer.create(ts_obj, ".sv", "timestamp");

    writer.create(o1, "alarmLevel", (int)currentLevel);
    writer.create(o2, "sensorPressed", sensorPressedState);
    writer.create(o3, "wifiRSSI", WiFi.RSSI());
    writer.create(o4, "uptime", (int)(millis() / MS_PER_SEC));
    writer.create(o5, "timestamp", ts_obj);

    writer.join(json, 5, o1, o2, o3, o4, o5);

    Database.update(aClient, pathBuffer, json, asyncResultHandler, "statusUpdateTask");
    statusUpdatePending = true;
    statusUpdateQueuedAt = millis();
    Serial.println(F("RTDB: status update sent"));

    lastFirebaseSync = millis();
  }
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

  if (aResult.uid() == "statusUpdateTask" && aResult.isError()) {
    unsigned long now = millis();
    if (now - lastStatusUpdateErrorLogMs >= FIREBASE_ERROR_LOG_INTERVAL_MS) {
      Firebase.printf("RTDB Error: status update, msg: %s, code: %d\n",
                      aResult.error().message().c_str(),
                      aResult.error().code());
      lastStatusUpdateErrorLogMs = now;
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

bool sendHistoryEvent(uint8_t level) {
  if (!canEnqueue()) return false;
  if (!timeSynced) return false;

  time_t now = time(nullptr);
  if (now <= 0) return false;

  Values::StringValue deviceIdValue(DEVICE_ID);
  Values::IntegerValue alarmValue((int)level);
  Values::BooleanValue sensorValue(sensorPressedState);
  Values::IntegerValue wifiValue(WiFi.RSSI());
  Values::IntegerValue uptimeValue((int)(millis() / MS_PER_SEC));
  Values::StringValue locationValue(DEVICE_LOCATION);
  Values::StringValue firmwareValue(FIRMWARE_VERSION);
  Values::TimestampValue tsValue(getTimestampString(now, 0));

  Document<Values::Value> doc("deviceId", Values::Value(deviceIdValue));
  doc.add("alarmLevel", Values::Value(alarmValue))
    .add("sensorPressed", Values::Value(sensorValue))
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
