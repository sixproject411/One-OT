SSL_CLIENT ssl_client;
AsyncClient aClient(ssl_client);
NoAuth no_auth;
FirebaseApp app;
RealtimeDatabase Database;
AsyncResult firebaseResult;

uint8_t previousAlarmLevel = 0;
unsigned long lastFirebaseSync = 0;
bool firebaseInitialized = false;

void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  ssl_client.setInsecure();
  ssl_client.setBufferSizes(1024, 512);

  initializeApp(aClient, app, getAuth(no_auth));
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
    object_t json;
    JsonWriter writer;

    String path = String("/devices/") + DEVICE_ID + "/status";

    writer.create(json, "alarmLevel", (int)sharedAlarmLevel);
    writer.create(json, "sensorPressed", sharedSensorPressed);
    writer.create(json, "wifiRSSI", WiFi.RSSI());
    writer.create(json, "uptime", (int)(millis() / 1000));
    writer.create(json, "timestamp", (int)(millis() / 1000));

    Database.update(aClient, path.c_str(), json, firebaseResult);

    lastFirebaseSync = millis();
  }
}

void processFirebaseResult() {
  if (!firebaseResult.isResult()) return;

  if (firebaseResult.isError()) {
    Serial.println(F("Firebase: Sync error"));
  }
}

void setDeviceInfo() {
  if (!wifiConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

  object_t json;
  JsonWriter writer;

  String path = String("/devices/") + DEVICE_ID + "/info";

  writer.create(json, "name", string_t(DEVICE_NAME));
  writer.create(json, "location", string_t(DEVICE_LOCATION));
  writer.create(json, "firmware", string_t(FIRMWARE_VERSION));

  Database.set<object_t>(aClient, path.c_str(), json, firebaseResult);
}
