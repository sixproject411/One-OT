#if ENABLE_WEB_SERVER

String getAlarmPatternName() {
  if (i2cBusIrrecoverable) {
    return "I2C_DEAD";
  }

  if (activeAlarmPattern == ALARM_PATTERN_S1) {
    return "S1";
  }

  if (activeAlarmPattern == ALARM_PATTERN_S2) {
    return "S2";
  }

  if (activeAlarmPattern == ALARM_PATTERN_ALL) {
    return "ALL";
  }

  if (activeAlarmPattern == ALARM_PATTERN_WARN) {
    return "WARN";
  }

  return "OFF";
}

String getDistanceStatus(bool sensorOk, bool readOk, bool timedOut, bool outOfRange) {
  if (!sensorOk) {
    return "ERROR";
  }

  if (outOfRange) {
    return "NO_SIGNAL";
  }

  if (timedOut) {
    return "TIMEOUT";
  }

  if (readOk) {
    return "OK";
  }

  return "ERROR";
}

String getJsonBool(bool value) {
  return value ? "true" : "false";
}

String formatJsonFloat(float value, unsigned int decimals) {
  if (isnan(value) || isinf(value)) {
    return "null";
  }

  return String(value, decimals);
}

String buildStatusJson() {
  const unsigned long now = millis();
  String json;
  json.reserve(512);

  json += "{\"uptime\":";
  json += now / 1000UL;
  json += ",\"temp\":";
  json += formatJsonFloat(currentTemperature, 1);
  json += ",\"hum\":";
  json += formatJsonFloat(currentHumidity, 1);
  json += ",\"tempOk\":";
  json += getJsonBool(temperatureReadOk);
  json += ",\"humOk\":";
  json += getJsonBool(humidityReadOk);
  json += ",\"d1\":";
  json += currentDistance1Mm;
  json += ",\"d2\":";
  json += currentDistance2Mm;
  json += ",\"d1Ok\":";
  json += getJsonBool(distanceSensor1Ok && distance1ReadOk && !distance1TimedOut && !distance1OutOfRange);
  json += ",\"d2Ok\":";
  json += getJsonBool(distanceSensor2Ok && distance2ReadOk && !distance2TimedOut && !distance2OutOfRange);
  json += ",\"d1Status\":\"";
  json += getDistanceStatus(distanceSensor1Ok, distance1ReadOk, distance1TimedOut, distance1OutOfRange);
  json += "\",\"d2Status\":\"";
  json += getDistanceStatus(distanceSensor2Ok, distance2ReadOk, distance2TimedOut, distance2OutOfRange);
  json += "\",\"s1\":";
  json += getJsonBool(slotS1Occupied);
  json += ",\"s2\":";
  json += getJsonBool(slotS2Occupied);
  json += ",\"s1sec\":";
  json += slotS1Occupied ? (now - slotS1StartedAt) / 1000UL : 0UL;
  json += ",\"s2sec\":";
  json += slotS2Occupied ? (now - slotS2StartedAt) / 1000UL : 0UL;
  json += ",\"alarm\":\"";
  json += getAlarmPatternName();
  json += "\",\"alarmOn\":";
  json += getJsonBool(alarmActive);
  json += ",\"i2cDead\":";
  json += getJsonBool(i2cBusIrrecoverable);
  json += ",\"i2c1Dead\":";
  json += getJsonBool(i2cBus1Irrecoverable);
  json += ",\"i2c2Dead\":";
  json += getJsonBool(i2cBus2Irrecoverable);
  json += ",\"sensor1Detected\":";
  json += getJsonBool(sensor1StableDetected);
  json += ",\"sensor2Detected\":";
  json += getJsonBool(sensor2StableDetected);
  json += ",\"rr\":";
  json += lastResetReason;
  json += "}";

  return json;
}

bool getPostedULong(AsyncWebServerRequest *request, const String &name, unsigned long &value) {
  if (!request->hasParam(name, true)) {
    return false;
  }

  value = strtoul(request->getParam(name, true)->value().c_str(), nullptr, 10);
  return true;
}

String buildErrorJson(const String &error) {
  String json;
  json.reserve(96 + error.length());
  json += "{\"error\":\"";
  json += error;
  json += "\"}";
  return json;
}

void initWebServer() {
  LittleFS.begin(true);
  WiFi.mode(WIFI_AP);
  delay(100);
  const String apSsid = String(WIFI_AP_SSID_PREFIX) + "-" + WiFi.softAPmacAddress();
  WiFi.softAP(apSsid.c_str(), WIFI_AP_PASS);

  server.on("/", HTTP_GET, [](AsyncWebServerRequest *request) {
    request->redirect("/index.html");
  });

  server.on("/api/status", HTTP_GET, [](AsyncWebServerRequest *request) {
    const String json = buildStatusJson();
    request->send(200, "application/json", json);
  });

  server.on("/api/config", HTTP_GET, [](AsyncWebServerRequest *request) {
    const String json = buildConfigJson();
    request->send(200, "application/json", json);
  });

  server.on("/api/config", HTTP_POST, [](AsyncWebServerRequest *request) {
    unsigned long holdMs = 0;
    unsigned long warn1Ms = 0;
    unsigned long warn2Ms = 0;
    unsigned long warn3Ms = 0;
    unsigned long warn4Ms = 0;
    unsigned long warn5Ms = 0;

    if (!getPostedULong(request, "trayHoldMs", holdMs) || !getPostedULong(request, "warnThreshold1Ms", warn1Ms) || !getPostedULong(request, "warnThreshold2Ms", warn2Ms) || !getPostedULong(request, "warnThreshold3Ms", warn3Ms) || !getPostedULong(request, "warnThreshold4Ms", warn4Ms) || !getPostedULong(request, "warnThreshold5Ms", warn5Ms)) {
      request->send(400, "application/json", buildErrorJson("missing config value"));
      return;
    }

    String error;
    if (!isTimerConfigValid(holdMs, warn1Ms, warn2Ms, warn3Ms, warn4Ms, warn5Ms, error)) {
      request->send(400, "application/json", buildErrorJson(error));
      return;
    }

    applyTimerConfig(holdMs, warn1Ms, warn2Ms, warn3Ms, warn4Ms, warn5Ms);
    saveTimerConfig();
    const String json = buildConfigJson();
    request->send(200, "application/json", json);
  });

  server.on("/api/config/reset", HTTP_POST, [](AsyncWebServerRequest *request) {
    resetTimerConfigToDefaults();
    const String json = buildConfigJson();
    request->send(200, "application/json", json);
  });

  server.on("/api/reset-history", HTTP_GET, [](AsyncWebServerRequest *request) {
    String json;
    resetHistoryGetJson(json);
    request->send(200, "application/json", json);
  });

  server.on("/api/restart", HTTP_POST, [](AsyncWebServerRequest *request) {
    request->send(200, "text/plain", "restarting");
    delay(100);
    ESP.restart();
  });

  server.serveStatic("/index.html", LittleFS, "/index.html");
  server.serveStatic("/style.css", LittleFS, "/style.css");
  server.serveStatic("/script.js", LittleFS, "/script.js");

  server.onNotFound([](AsyncWebServerRequest *request) {
    request->send(404, "text/plain", "Not found");
  });

  server.begin();
}

#endif
