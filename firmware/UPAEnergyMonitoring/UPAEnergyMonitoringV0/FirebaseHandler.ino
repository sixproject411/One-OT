void sendReadingToRealtimeDatabase(float voltage, float current, float power,
                                   float energy, float frequency, float powerFactor, float cost) {
  time_t now;
  time(&now);
  char timestampStr[25];
  strftime(timestampStr, sizeof(timestampStr), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));

  String dbPath = "/devices/" + String(DEVICE_ID) + "/latest";

  object_t json, obj1, obj2, obj3, obj4, obj5, obj6, obj7, obj8, obj9, obj10, obj11, obj12;
  JsonWriter writer;

  writer.create(obj1, "deviceId", String(DEVICE_ID));
  writer.create(obj2, "timestamp", String(timestampStr));
  writer.create(obj3, "voltage", number_t(voltage, 2));
  writer.create(obj4, "current", number_t(current, 2));
  writer.create(obj5, "power", number_t(power, 2));
  writer.create(obj6, "energy", number_t(energy, 3));
  writer.create(obj7, "frequency", number_t(frequency, 1));
  writer.create(obj8, "powerFactor", number_t(powerFactor, 2));
  writer.create(obj9, "cost", number_t(cost, 0));
  writer.create(obj10, "location", String(DEVICE_LOCATION));
  writer.create(obj11, "deviceName", String(DEVICE_NAME));
  writer.create(obj12, "createdAt", String(timestampStr));

  writer.join(json, 12, obj1, obj2, obj3, obj4, obj5, obj6, obj7, obj8, obj9, obj10, obj11, obj12);

  Database.set<object_t>(aClient, dbPath, json, databaseResult);
}

void sendReadingToFirestore(float voltage, float current, float power,
                            float energy, float frequency, float powerFactor, float cost) {
  time_t now;
  time(&now);
  char timestampStr[25];
  strftime(timestampStr, sizeof(timestampStr), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));

  String documentPath = "energy_readings";

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(DEVICE_ID)));
  doc.add("timestamp", Values::Value(Values::TimestampValue(timestampStr)));
  doc.add("voltage", Values::Value(Values::DoubleValue(number_t(voltage, 2))));
  doc.add("current", Values::Value(Values::DoubleValue(number_t(current, 2))));
  doc.add("power", Values::Value(Values::DoubleValue(number_t(power, 2))));
  doc.add("energy", Values::Value(Values::DoubleValue(number_t(energy, 3))));
  doc.add("frequency", Values::Value(Values::DoubleValue(number_t(frequency, 1))));
  doc.add("powerFactor", Values::Value(Values::DoubleValue(number_t(powerFactor, 2))));
  doc.add("cost", Values::Value(Values::DoubleValue(number_t(cost, 0))));
  doc.add("location", Values::Value(Values::StringValue(DEVICE_LOCATION)));
  doc.add("deviceName", Values::Value(Values::StringValue(DEVICE_NAME)));
  doc.add("createdAt", Values::Value(Values::TimestampValue(timestampStr)));

  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                      documentPath, DocumentMask(), doc, firestoreResult);
}

void processFirebaseResult(AsyncResult& aResult) {
  static bool firestoreSuccessPrinted = false;

  if (!aResult.isResult()) return;

  if (aResult.isEvent()) {
    Firebase.printf("Event task: %s, msg: %s, code: %d\n",
                    aResult.uid().c_str(), aResult.eventLog().message().c_str(),
                    aResult.eventLog().code());
  }

  if (aResult.isDebug()) {
    Firebase.printf("Debug task: %s, msg: %s\n",
                    aResult.uid().c_str(), aResult.debug().c_str());
  }

  if (aResult.isError()) {
    Firebase.printf("❌ Firestore Error: %s\n", aResult.error().message().c_str());
  }

  if (aResult.available()) {
    if (!firestoreSuccessPrinted) {
      Serial.println("✅ Data successfully sent to Firestore!");
      firestoreSuccessPrinted = true;
    }
  }
}

void processDatabaseResult(AsyncResult& aResult) {
  static bool databaseSuccessPrinted = false;

  if (!aResult.isResult()) return;

  if (aResult.isEvent()) {
    Firebase.printf("Event task: %s, msg: %s, code: %d\n",
                    aResult.uid().c_str(), aResult.eventLog().message().c_str(),
                    aResult.eventLog().code());
  }

  if (aResult.isDebug()) {
    Firebase.printf("Debug task: %s, msg: %s\n",
                    aResult.uid().c_str(), aResult.debug().c_str());
  }

  if (aResult.isError()) {
    Firebase.printf("❌ Realtime Database Error: %s\n", aResult.error().message().c_str());
  }

  if (aResult.available()) {
    if (!databaseSuccessPrinted) {
      Serial.println("✅ Data successfully sent to Realtime Database!");
      databaseSuccessPrinted = true;
    }
  }
}

void processCommandResult(AsyncResult& aResult) {
  if (!aResult.isResult()) return;

  if (aResult.available()) {
    String commandValue = aResult.to<RealtimeDatabaseResult>().to<String>();

    if (commandValue == "1") {
      Serial.println("=== Reset Energy Command Received ===");

#ifdef TEST_MODE
      Serial.println("✅ Energy counter reset simulated (test mode)");
#else
      sensorEnergy = 0;
      sensorCost = 0;

      Preferences preferences;
      preferences.begin("energy", false);
      preferences.putFloat("totalEnergy", 0.0f);
      preferences.putFloat("totalCost", 0.0f);
      preferences.putULong("lastResetTime", millis());
      preferences.end();

      Serial.println("✅ Energy and cost counters reset to zero!");
      Serial.println("💾 Reset state saved to Preferences");
#endif

      String commandPath = "/devices/" + String(DEVICE_ID) + "/commands/reset_energy";
      Database.set(aClient, commandPath, 0, commandResult);
      Serial.println("Command cleared from database");
      Serial.println();
    }
  }

  if (aResult.isError()) {
    if (aResult.error().code() != 404) {
      Firebase.printf("Command check error: %s\n", aResult.error().message().c_str());
    }
  }
}