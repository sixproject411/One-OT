void sensorTask(void* parameter) {
  for (;;) {
    readSensorData();
    vTaskDelay(1000 / portTICK_PERIOD_MS);
  }
}

void firebaseTask(void* parameter) {
  Serial.println("Initializing Firebase in task...");
  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  Serial.println("Initializing Firebase app...");
  initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");

  app.getApp<Firestore::Documents>(Docs);
  app.getApp<RealtimeDatabase>(Database);

  Database.url(DATABASE_URL);

  unsigned long lastRealtimeSendTime = 0;
  unsigned long lastFirestoreSendTime = 0;
  unsigned long lastCommandCheckTime = 0;
  unsigned long currentTime = 0;

  for (;;) {
    app.loop();

    currentTime = millis();

    if (app.ready() && (currentTime - lastRealtimeSendTime >= REALTIME_INTERVAL)) {
      if (!isnan(sensorVoltage) && !isnan(sensorCurrent) && !isnan(sensorPower) && !isnan(sensorEnergy) && !isnan(sensorFrequency) && !isnan(sensorPowerFactor) && isValidReading(sensorVoltage, sensorCurrent, sensorPower, sensorFrequency, sensorPowerFactor)) {
        lastRealtimeSendTime = currentTime;
        sendReadingToRealtimeDatabase(sensorVoltage, sensorCurrent, sensorPower,
                                      sensorEnergy, sensorFrequency, sensorPowerFactor, sensorCost);
        Serial.println("Firebase Task: Data sent to RTDB");
      } else {
        Serial.println("Firebase Task: Skipping RTDB send - invalid sensor readings");
        lastRealtimeSendTime = currentTime;
      }
    }

    if (app.ready() && (currentTime - lastFirestoreSendTime >= FIRESTORE_INTERVAL)) {
      if (!isnan(sensorVoltage) && !isnan(sensorCurrent) && !isnan(sensorPower) && !isnan(sensorEnergy) && !isnan(sensorFrequency) && !isnan(sensorPowerFactor) && isValidReading(sensorVoltage, sensorCurrent, sensorPower, sensorFrequency, sensorPowerFactor)) {
        lastFirestoreSendTime = currentTime;
        sendReadingToFirestore(sensorVoltage, sensorCurrent, sensorPower,
                               sensorEnergy, sensorFrequency, sensorPowerFactor, sensorCost);
        Serial.println("Firebase Task: Data sent to Firestore");
      } else {
        Serial.println("Firebase Task: Skipping Firestore send - invalid sensor readings");
        lastFirestoreSendTime = currentTime;
      }
    }

    currentTime = millis();
    if (currentTime - lastCommandCheckTime >= COMMAND_CHECK_INTERVAL) {
      lastCommandCheckTime = currentTime;

      String commandPath = "/devices/" + String(DEVICE_ID) + "/commands/reset_energy";
      Database.get(aClient, commandPath, commandResult);
    }

    processFirebaseResult(firestoreResult);
    processDatabaseResult(databaseResult);
    processCommandResult(commandResult);

    vTaskDelay(50 / portTICK_PERIOD_MS);
  }
}