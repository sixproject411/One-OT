void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);

  firebaseInitialized = true;
  Serial.println(F("Firebase: Initialized"));
}

void syncFirebase() {
  if (!wifiConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

  bool shouldSync = false;

  if (FIREBASE_CHANGE_DETECT && sharedAlarmLevel != previousAlarmLevel) {
    shouldSync = true;
    previousAlarmLevel = sharedAlarmLevel;
  }

  if (millis() - lastFirebaseSync >= FIREBASE_SYNC_INTERVAL_MS) {
    shouldSync = true;
  }

  if (shouldSync) {
    object_t json, ts_obj;
    JsonWriter writer;

    String path = String("/projects/UPATrayWatcher/devices/") + DEVICE_ID + "/status";

    writer.create(ts_obj, ".sv", "timestamp");
    
    writer.create(json, "alarmLevel", (int)sharedAlarmLevel);
    writer.create(json, "sensorPressed", sharedSensorPressed);
    writer.create(json, "wifiRSSI", WiFi.RSSI());
    writer.create(json, "uptime", (int)(millis() / 1000));
    writer.create(json, "timestamp", ts_obj);

    Database.update(aClient, path.c_str(), json, firebaseResult);

    lastFirebaseSync = millis();
  }
}

void processFirebaseResult() {
  if (!firebaseResult.isResult()) return;

  if (firebaseResult.isError()) {
    Firebase.printf("Firebase Error: %d, %s\n", firebaseResult.error().code(), firebaseResult.error().message().c_str());
  }
}

void setDeviceInfo() {
  if (!wifiConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

  object_t json;
  JsonWriter writer;

  String path = String("/projects/UPATrayWatcher/devices/") + DEVICE_ID + "/info";

  writer.create(json, "name", string_t(DEVICE_NAME));
  writer.create(json, "location", string_t(DEVICE_LOCATION));
  writer.create(json, "firmware", string_t(FIRMWARE_VERSION));

  Database.set<object_t>(aClient, path.c_str(), json, firebaseResult);
}
