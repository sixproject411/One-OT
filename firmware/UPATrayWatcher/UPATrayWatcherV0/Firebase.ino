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

void syncFirebase() {
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

  bool shouldSync = false;

  if (FIREBASE_CHANGE_DETECT && sharedAlarmLevel != previousAlarmLevel) {
    unsigned long now = millis();
    if (now - lastFirebaseSync >= FIREBASE_MIN_SYNC_INTERVAL_MS) {
      shouldSync = true;
      previousAlarmLevel = sharedAlarmLevel;
    }
  }

  if (millis() - lastFirebaseSync >= FIREBASE_SYNC_INTERVAL_MS) {
    shouldSync = true;
  }

  if (shouldSync) {
    object_t json, ts_obj, o1, o2, o3, o4, o5;
    JsonWriter writer;

    static char pathBuffer[128];
    snprintf(pathBuffer, sizeof(pathBuffer), "/projects/UPATrayWatcher/devices/%s/status", DEVICE_ID);

    writer.create(ts_obj, ".sv", "timestamp");

    writer.create(o1, "alarmLevel", (int)sharedAlarmLevel);
    writer.create(o2, "sensorPressed", sharedSensorPressed);
    writer.create(o3, "wifiRSSI", WiFi.RSSI());
    writer.create(o4, "uptime", (int)(millis() / 1000));
    writer.create(o5, "timestamp", ts_obj);

    writer.join(json, 5, o1, o2, o3, o4, o5);

    Database.update(aClient, pathBuffer, json, firebaseResult);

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

  if (aResult.isError()) {
    Firebase.printf("Firebase Error: %s, msg: %s, code: %d\n",
                    aResult.uid().c_str(),
                    aResult.error().message().c_str(),
                    aResult.error().code());
  }

  if (aResult.isEvent()) {
    Firebase.printf("Firebase Event: %s, msg: %s, code: %d\n",
                    aResult.uid().c_str(),
                    aResult.eventLog().message().c_str(),
                    aResult.eventLog().code());
  }
}

void processFirebaseResult() {
  asyncResultHandler(firebaseResult);
}

void processFirestoreResult() {
  asyncResultHandler(firestoreResult);
}

void setDeviceInfo() {
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

  if (deviceInfoState == INFO_SENT) return;

  unsigned long now = millis();

  if (deviceInfoState == INFO_SENDING) {
    if (now - lastDeviceInfoAttempt > 60000) {
      deviceInfoState = INFO_PENDING;
    } else {
      return;
    }
  }

  if (deviceInfoState == INFO_PENDING) {
    if (now - lastDeviceInfoAttempt < 30000 && lastDeviceInfoAttempt != 0) {
      return;
    }

    lastDeviceInfoAttempt = now;
    deviceInfoState = INFO_SENDING;

    object_t json, o1, o2, o3;
    JsonWriter writer;

    static char pathBuffer[128];
    snprintf(pathBuffer, sizeof(pathBuffer), "/projects/UPATrayWatcher/devices/%s/info", DEVICE_ID);

    writer.create(o1, "name", string_t(DEVICE_NAME));
    writer.create(o2, "location", string_t(DEVICE_LOCATION));
    writer.create(o3, "firmware", string_t(FIRMWARE_VERSION));

    writer.join(json, 3, o1, o2, o3);

    Database.set<object_t>(aClient, pathBuffer, json, asyncResultHandler, "setDeviceInfoTask");
    Serial.println(F("Device Info: Sending..."));
  }
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f) {
    sec = 0x3afff4417f;
  }

  if (nano > 0x3b9ac9ff) {
    nano = 0x3b9ac9ff;
  }

  time_t now = sec;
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

bool sendHistoryEvent(uint8_t level) {
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return false;
  if (!app.ready()) return false;
  if (!timeSynced) return false;

  time_t now = time(nullptr);
  if (now <= 0) return false;

  Values::StringValue deviceIdValue(DEVICE_ID);
  Values::IntegerValue alarmValue((int)level);
  Values::BooleanValue sensorValue(sharedSensorPressed);
  Values::IntegerValue wifiValue(WiFi.RSSI());
  Values::IntegerValue uptimeValue((int)(millis() / 1000));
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

  String documentPath = "projects/tray-watcher/history";
  Docs.createDocument(
    aClient,
    Firestore::Parent(FIREBASE_PROJECT_ID),
    documentPath,
    DocumentMask(),
    doc,
    firestoreResult
  );
  return true;
}
