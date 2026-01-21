void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);

  firebaseInitialized = true;
  Serial.println(F("Firebase: Initialized"));
}

void refreshFirebase() {
  if (!firebaseInitialized) return;

  Serial.println(F("Firebase: Refreshing session..."));

  Database.resetApp();

  vTaskDelay(pdMS_TO_TICKS(500));

  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);

  Serial.println(F("Firebase: Session refreshed"));
}

void syncFirebase() {
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return;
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

    static char pathBuffer[80];
    snprintf(pathBuffer, sizeof(pathBuffer), "/projects/UPATrayWatcher/devices/%s/status", DEVICE_ID);

    writer.create(ts_obj, ".sv", "timestamp");

    writer.create(json, "alarmLevel", (int)sharedAlarmLevel);
    writer.create(json, "sensorPressed", sharedSensorPressed);
    writer.create(json, "wifiRSSI", WiFi.RSSI());
    writer.create(json, "uptime", (int)(millis() / 1000));
    writer.create(json, "timestamp", ts_obj);

    Database.update(aClient, pathBuffer, json, firebaseResult);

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
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

  object_t json;
  JsonWriter writer;

  static char pathBuffer[80];
  snprintf(pathBuffer, sizeof(pathBuffer), "/projects/UPATrayWatcher/devices/%s/info", DEVICE_ID);

  writer.create(json, "name", string_t(DEVICE_NAME));
  writer.create(json, "location", string_t(DEVICE_LOCATION));
  writer.create(json, "firmware", string_t(FIRMWARE_VERSION));

  Database.set<object_t>(aClient, pathBuffer, json, firebaseResult);
}
