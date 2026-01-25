#if defined(ENABLE_ONLINE_MODE)

void setupFirebaseStreaming() {
  streamClient.setSSEFilters("get,put,patch,keep-alive,cancel,auth_revoked");
}

void initializeFirebase() {
  Serial.println("Firebase init...");
  set_ssl_client_insecure_and_buffer(ssl_client);
  set_ssl_client_insecure_and_buffer(stream_ssl_client);
  initializeApp(aClient, app, getAuth(user_auth), 10000);
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);
  setupFirebaseStreaming();
  Serial.println("Firebase ready");
}

void publishStatus() {
  if (!app.ready()) {
    Serial.println("DEBUG: Firebase app not ready");
    return;
  }

  String statusPath = "/biscuit-counter/devices/" + deviceId + "/status";
  String jsonPayload = "{";
  jsonPayload += "\"connected\":true,";
  jsonPayload += "\"uptime\":" + String((int)(millis() / 1000)) + ",";
  jsonPayload += "\"lastUpdate\":\"" + getIsoTimestamp() + "\",";
  jsonPayload += "\"version\":\"2.0.0\",";
  jsonPayload += "\"wifi\":{";
  jsonPayload += "\"mode\":\"STA\",";
  jsonPayload += "\"status\":\"" + String(WiFi.status() == WL_CONNECTED ? "Connected" : "Disconnected") + "\",";
  jsonPayload += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  jsonPayload += "\"ssid\":\"" + WiFi.SSID() + "\"";
  jsonPayload += "},";
  jsonPayload += "\"hardware\":{";
  jsonPayload += "\"biscuitCount\":" + String(biscuitCount) + ",";
  
#if CONTROL_MODE == "servo"
  jsonPayload += "\"servoAngle\":" + String(currentServoAngle) + ",";
#elif CONTROL_MODE == "pneumatic"
  jsonPayload += "\"valveState\":" + String(pneumaticValveState ? "true" : "false") + ",";
#endif
  
  jsonPayload += "\"displayValue\":" + String(biscuitCount);
  jsonPayload += "}";

  Database.set<object_t>(
    aClient, statusPath, object_t(jsonPayload.c_str()),
    [](AsyncResult& aResult) {
      if (aResult.isResult()) {
        if (aResult.isError()) {
          Serial.printf("❌ Status publish error: %s (code: %d)\n",
                        aResult.error().message().c_str(), aResult.error().code());
        }
      } else {
        Serial.println("⚠️ No result from status publish");
      }
    },
    "status");
}

  String statusPath = "/biscuit-counter/devices/" + deviceId + "/status";
  String jsonPayload = "{";
  jsonPayload += "\"connected\":true,";
  jsonPayload += "\"uptime\":" + String((int)(millis() / 1000)) + ",";
  jsonPayload += "\"lastUpdate\":\"" + getIsoTimestamp() + "\",";
  jsonPayload += "\"version\":\"1.0.0\",";
  jsonPayload += "\"wifi\":{";
  jsonPayload += "\"mode\":\"STA\",";
  jsonPayload += "\"status\":\"" + String(WiFi.status() == WL_CONNECTED ? "Connected" : "Disconnected") + "\",";
  jsonPayload += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  jsonPayload += "\"ssid\":\"" + WiFi.SSID() + "\"";
  jsonPayload += "},";
  jsonPayload += "\"hardware\":{";
  jsonPayload += "\"biscuitCount\":" + String(biscuitCount) + ",";
  jsonPayload += "\"servoAngle\":" + String(currentServoAngle) + ",";
  jsonPayload += "\"displayValue\":" + String(biscuitCount);
  jsonPayload += "}";
  jsonPayload += "}";

  Database.set<object_t>(
    aClient, statusPath, object_t(jsonPayload.c_str()),
    [](AsyncResult& aResult) {
      if (aResult.isResult()) {
        if (aResult.isError()) {
          Serial.printf("❌ Status publish error: %s (code: %d)\n",
                        aResult.error().message().c_str(), aResult.error().code());
        }
      } else {
        Serial.println("⚠️ No result from status publish");
      }
    },
    "status");
}

void listenToSettings() {
  if (!app.ready()) return;
  String settingsPath = "/biscuit-counter/devices/" + deviceId + "/settings";
  Database.get(streamClient, settingsPath, processSettingsStream, true, "settings");
}

void listenToCommands() {
  if (!app.ready()) return;
  String commandsPath = "/biscuit-counter/devices/" + deviceId + "/commands";
  Database.get(streamClient, commandsPath, processCommandsStream, true, "commands");
}

void processSettingsStream(AsyncResult& aResult) {
  if (!aResult.isResult()) return;

  if (aResult.isEvent()) {
    Serial.printf("Settings Event: %s\n", aResult.eventLog().message().c_str());
  }

  if (aResult.isError()) {
    Serial.printf("Settings Error: %s\n", aResult.error().message().c_str());
    return;
  }

  if (aResult.available()) {
    RealtimeDatabaseResult& result = aResult.to<RealtimeDatabaseResult>();
    if (result.isStream()) {
      Serial.println("----------------------------");
      Serial.printf("Settings task: %s\n", aResult.uid().c_str());
      Serial.printf("event: %s\n", result.event().c_str());
      Serial.printf("path: %s\n", result.dataPath().c_str());
      Serial.printf("data: %s\n", result.to<const char*>());

      if (result.event() == "put" || result.event() == "patch") {
        String jsonData = result.to<String>();
        applySettingsFromFirebase(jsonData);
      }
    } else {
      Serial.printf("Settings payload: %s\n", aResult.c_str());
    }
  }
}

void processCommandsStream(AsyncResult& aResult) {
  if (!aResult.isResult()) return;

  if (aResult.isEvent()) {
    Serial.printf("Commands Event: %s\n", aResult.eventLog().message().c_str());
  }

  if (aResult.isError()) {
    Serial.printf("Commands Error: %s\n", aResult.error().message().c_str());
    return;
  }

  if (aResult.available()) {
    RealtimeDatabaseResult& result = aResult.to<RealtimeDatabaseResult>();
    if (result.isStream()) {
      Serial.println("----------------------------");
      Serial.printf("Commands task: %s\n", aResult.uid().c_str());
      Serial.printf("event: %s\n", result.event().c_str());
      Serial.printf("path: %s\n", result.dataPath().c_str());
      Serial.printf("data: %s\n", result.to<const char*>());

      if (result.event() == "put") {
        String jsonData = result.to<String>();
        processCommandsFromFirebase(jsonData);
      }
    } else {
      Serial.printf("Commands payload: %s\n", aResult.c_str());
    }
  }
}

void publishHardwareState() {
  if (!app.ready()) return;

  String hardwarePath = "/biscuit-counter/devices/" + deviceId + "/hardware";
  String jsonPayload = "{";
  jsonPayload += "\"biscuitCount\":" + String(biscuitCount) + ",";
  
#if CONTROL_MODE == "servo"
  jsonPayload += "\"servoAngle\":" + String(currentServoAngle) + ",";
#elif CONTROL_MODE == "pneumatic"
  jsonPayload += "\"valveState\":" + String(pneumaticValveState ? "true" : "false") + ",";
#endif
  
  jsonPayload += "\"displayValue\":" + String(biscuitCount);
  jsonPayload += "}";

  Database.update<object_t>(
    aClient, hardwarePath, object_t(jsonPayload.c_str()),
    [](AsyncResult& aResult) {
      if (aResult.isResult()) {
        if (aResult.isError()) {
          Serial.printf("❌ Hardware publish error: %s (code: %d)\n",
                        aResult.error().message().c_str(), aResult.error().code());
        }
      }
    },
    "hardware");
}

void processFirebaseLoop() {
  if (wifiConnected && app.ready()) {
    app.loop();
    Database.loop();
  }
}

void applySettingsFromFirebase(String jsonData) {
  Serial.println("Settings update: " + jsonData);
  bool settingsChanged = false;

  auto extractValue = [](String data, String key) -> int {
    String searchKey = "\"" + key + "\":";
    int colonPos = data.indexOf(searchKey);
    if (colonPos == -1) return -1;
    int valueStart = colonPos + searchKey.length();
    int commaPos = data.indexOf(",", valueStart);
    int bracePos = data.indexOf("}", valueStart);
    int valueEnd = (commaPos != -1 && commaPos < bracePos) ? commaPos : bracePos;
    if (valueEnd == -1) return -1;
    String valueStr = data.substring(valueStart, valueEnd);
    valueStr.trim();
    return valueStr.toInt();
  };

  if (jsonData.indexOf("countThreshold") > -1) {
    int value = extractValue(jsonData, "countThreshold");
    if (value != -1) {
      countThreshold = value;
      Serial.printf("Updated countThreshold: %d\n", countThreshold);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("sensorDebounceMs") > -1) {
    int value = extractValue(jsonData, "sensorDebounceMs");
    if (value != -1) {
      sensorDebounceMs = value;
      Serial.printf("Updated sensorDebounceMs: %d\n", sensorDebounceMs);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("displayBrightness") > -1) {
    int value = extractValue(jsonData, "displayBrightness");
    if (value != -1) {
      displayBrightness = (uint8_t)value;
      display.setBrightness(displayBrightness);
      Serial.printf("Updated displayBrightness: %d\n", displayBrightness);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("delayBeforeSort") > -1) {
    int value = extractValue(jsonData, "delayBeforeSort");
    if (value != -1) {
      delayBeforeSort = value;
      Serial.printf("Updated delayBeforeSort: %d\n", delayBeforeSort);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("delayAfterSort") > -1) {
    int value = extractValue(jsonData, "delayAfterSort");
    if (value != -1) {
      delayAfterSort = value;
      Serial.printf("Updated delayAfterSort: %d\n", delayAfterSort);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("delayBeforeHome") > -1) {
    int value = extractValue(jsonData, "delayBeforeHome");
    if (value != -1) {
      delayBeforeHome = value;
      Serial.printf("Updated delayBeforeHome: %d\n", delayBeforeHome);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("delayAfterHome") > -1) {
    int value = extractValue(jsonData, "delayAfterHome");
    if (value != -1) {
      delayAfterHome = value;
      Serial.printf("Updated delayAfterHome: %d\n", delayAfterHome);
      settingsChanged = true;
    }
  }

#if CONTROL_MODE == "servo"
  if (jsonData.indexOf("servoHomeAngle") > -1) {
    int value = extractValue(jsonData, "servoHomeAngle");
    if (value != -1) {
      servoHomeAngle = value;
      Serial.printf("Updated servoHomeAngle: %d\n", servoHomeAngle);
      settingsChanged = true;
    }
  }

  if (jsonData.indexOf("servoSortAngle") > -1) {
    int value = extractValue(jsonData, "servoSortAngle");
    if (value != -1) {
      servoSortAngle = value;
      Serial.printf("Updated servoSortAngle: %d\n", servoSortAngle);
      settingsChanged = true;
    }
  }

#elif CONTROL_MODE == "pneumatic"
  if (jsonData.indexOf("invertOutput") > -1) {
    auto extractBool = [](String data, String key) -> bool {
      String searchKey = "\"" + key + "\":";
      int colonPos = data.indexOf(searchKey);
      if (colonPos == -1) return false;
      int valueStart = colonPos + searchKey.length();
      String valueStr = data.substring(valueStart, valueStart + 5).trim();
      return valueStr == "true";
    };
    
    bool newInvert = extractBool(jsonData, "invertOutput");
    if (invertOutput != newInvert) {
      invertOutput = newInvert;
      Serial.printf("Updated invertOutput: %d\n", invertOutput);
      settingsChanged = true;
    }
  }
#endif

  if (settingsChanged) {
    saveSettings();
    showSuccessFeedback();
    Serial.println("Settings applied and saved to NVS");
  } else {
    Serial.println("No settings were changed");
  }
}

void processCommandsFromFirebase(String jsonData) {
  Serial.println("Command: " + jsonData);

  if (jsonData.indexOf("\"resetCounter\":true") > -1) {
    resetCounter();
    String responsesPath = "/biscuit-counter/devices/" + deviceId + "/responses";
    Database.set<bool>(
      aClient, responsesPath + "/resetCounter", true, [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Response error: %s\n", aResult.error().message().c_str());
      },
      "resp");
    Database.set<object_t>(
      aClient, "/biscuit-counter/devices/" + deviceId + "/commands/resetCounter", object_t(), [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Clear cmd error: %s\n", aResult.error().message().c_str());
      },
      "clear");
  }

  if (jsonData.indexOf("\"resetESP32\":true") > -1) {
    Serial.println("ESP32 reset command received");
    ESP.restart();
  }

  if (jsonData.indexOf("\"defaults\":true") > -1) {
    resetToDefaults();
    String responsesPath = "/biscuit-counter/devices/" + deviceId + "/responses";
    Database.set<bool>(
      aClient, responsesPath + "/defaults", true, [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Response error: %s\n", aResult.error().message().c_str());
      },
      "resp");
    Database.set<object_t>(
      aClient, "/biscuit-counter/devices/" + deviceId + "/commands/defaults", object_t(), [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Clear cmd error: %s\n", aResult.error().message().c_str());
      },
      "clear");
  }

  if (jsonData.indexOf("\"testSensor\":true") > -1) {
    testSensor();
    String responsesPath = "/biscuit-counter/devices/" + deviceId + "/responses";
    Database.set<bool>(
      aClient, responsesPath + "/testSensor", true, [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Response error: %s\n", aResult.error().message().c_str());
      },
      "resp");
    Database.set<object_t>(
      aClient, "/biscuit-counter/devices/" + deviceId + "/commands/testSensor", object_t(), [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Clear cmd error: %s\n", aResult.error().message().c_str());
      },
      "clear");
  }

#if CONTROL_MODE == "servo"
  if (jsonData.indexOf("\"testServo\"") > -1) {
    int position = 0;
    if (jsonData.indexOf("\"home\"") > -1) {
      position = servoHomeAngle;
    } else if (jsonData.indexOf("\"sort\"") > -1) {
      position = servoSortAngle;
    }
    testServo(position);
    String responsesPath = "/biscuit-counter/devices/" + deviceId + "/responses";
    Database.set<bool>(
      aClient, responsesPath + "/testServo", true, [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Response error: %s\n", aResult.error().message().c_str());
      },
      "resp");
    Database.set<object_t>(
      aClient, "/biscuit-counter/devices/" + deviceId + "/commands/testServo", object_t(), [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Clear cmd error: %s\n", aResult.error().message().c_str());
      },
      "clear");
  }

#elif CONTROL_MODE == "pneumatic"
  if (jsonData.indexOf("\"testValve\"") > -1) {
    bool activate = jsonData.indexOf("\"activate\"") > -1;
    if (activate) {
      digitalWrite(PNEUMATIC_PIN, invertOutput ? LOW : HIGH);
      pneumaticValveState = true;
      delay(1000);
      digitalWrite(PNEUMATIC_PIN, invertOutput ? HIGH : LOW);
      pneumaticValveState = false;
    }
    String responsesPath = "/biscuit-counter/devices/" + deviceId + "/responses";
    Database.set<bool>(
      aClient, responsesPath + "/testValve", true, [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Response error: %s\n", aResult.error().message().c_str());
      },
      "resp");
    Database.set<object_t>(
      aClient, "/biscuit-counter/devices/" + deviceId + "/commands/testValve", object_t(), [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Clear cmd error: %s\n", aResult.error().message().c_str());
      },
      "clear");
  }
#endif

  if (jsonData.indexOf("\"testDisplay\"") > -1) {
    int start = jsonData.indexOf("\"value\":") + 8;
    int end = jsonData.indexOf("}", start);
    String valueStr = jsonData.substring(start, end);
    int value = valueStr.toInt();
    testDisplay(value);
    String responsesPath = "/biscuit-counter/devices/" + deviceId + "/responses";
    Database.set<bool>(
      aClient, responsesPath + "/testDisplay", true, [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Response error: %s\n", aResult.error().message().c_str());
      },
      "resp");
    Database.set<object_t>(
      aClient, "/biscuit-counter/devices/" + deviceId + "/commands/testDisplay", object_t(), [](AsyncResult& aResult) {
        if (aResult.isError()) Serial.printf("Clear cmd error: %s\n", aResult.error().message().c_str());
      },
      "clear");
  }
}

#endif
