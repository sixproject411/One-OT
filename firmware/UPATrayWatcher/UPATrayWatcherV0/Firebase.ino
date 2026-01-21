enum DeviceInfoState {
  INFO_PENDING,
  INFO_SENDING,
  INFO_SENT
};

DeviceInfoState deviceInfoState = INFO_PENDING;
unsigned long lastDeviceInfoAttempt = 0;

void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  initializeApp(aClient, app, getAuth(user_auth), asyncResultHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);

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
    object_t json, ts_obj;
    JsonWriter writer;

    static char pathBuffer[128];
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

void setDeviceInfo() {
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return;
  if (!app.ready()) return;
  
  if (deviceInfoState == INFO_SENT) return;

  unsigned long now = millis();

  // Retry backoff (30s) or Timeout check (60s stuck in SENDING)
  if (deviceInfoState == INFO_SENDING) {
      if (now - lastDeviceInfoAttempt > 60000) {
          deviceInfoState = INFO_PENDING; // Timeout, force retry
      } else {
          return; // Still waiting
      }
  }

  if (deviceInfoState == INFO_PENDING) {
      if (now - lastDeviceInfoAttempt < 30000 && lastDeviceInfoAttempt != 0) {
          return; // Backoff period
      }

      lastDeviceInfoAttempt = now;
      deviceInfoState = INFO_SENDING;
      
      object_t json;
      JsonWriter writer;

      static char pathBuffer[128];
      snprintf(pathBuffer, sizeof(pathBuffer), "/projects/UPATrayWatcher/devices/%s/info", DEVICE_ID);

      writer.create(json, "name", string_t(DEVICE_NAME));
      writer.create(json, "location", string_t(DEVICE_LOCATION));
      writer.create(json, "firmware", string_t(FIRMWARE_VERSION));

      Database.set<object_t>(aClient, pathBuffer, json, asyncResultHandler, "setDeviceInfoTask");
      Serial.println(F("Device Info: Sending..."));
  }
}
