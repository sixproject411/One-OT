void initFirebase() {
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  initializeApp(aClient, app, getAuth(user_auth), asyncResultHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);

  firebaseInitialized = true;
  Serial.println(F("Firebase: Initialized"));
}

const char *getLedStateString() {
  if (feedbackState == FEEDBACK_ON) {
    return "on";
  }
  if (feedbackState == FEEDBACK_ERROR) {
    return "blink";
  }
  return "off";
}

void syncFirebase() {
  if (!wifiConnected || !internetConnected || !firebaseInitialized) return;
  if (!app.ready()) return;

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
    object_t json, ts_obj, o1, o2;
    JsonWriter writer;

    static char pathBuffer[128];
    snprintf(pathBuffer, sizeof(pathBuffer), RTDB_PATH_STATUS, DEVICE_ID);

    writer.create(ts_obj, ".sv", "timestamp");
    writer.create(o1, "ledState", string_t(getLedStateString()));
    writer.create(o2, "timestamp", ts_obj);

    writer.join(json, 2, o1, o2);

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
