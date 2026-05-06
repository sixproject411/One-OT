#if ENABLE_WEB_SERVER

const size_t STATUS_JSON_BUFFER_SIZE = 768;
const size_t CONFIG_JSON_BUFFER_SIZE = 192;

const char *getAlarmPatternName() {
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

const char *getDistanceStatus(bool sensorOk, bool readOk, bool timedOut, bool outOfRange) {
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

const char *getJsonBool(bool value) {
  return value ? "true" : "false";
}

void writeJsonFloat(char *buffer, size_t size, float value, unsigned int decimals) {
  if (isnan(value) || isinf(value)) {
    snprintf(buffer, size, "null");
    return;
  }

  dtostrf(value, 0, decimals, buffer);
}

void buildStatusJson(char *json, size_t size) {
  const unsigned long now = millis();
  char tempBuffer[24];
  char humBuffer[24];

  writeJsonFloat(tempBuffer, sizeof(tempBuffer), currentTemperature, 1);
  writeJsonFloat(humBuffer, sizeof(humBuffer), currentHumidity, 1);

  snprintf(
    json,
    size,
    "{\"uptime\":%lu,\"temp\":%s,\"hum\":%s,\"tempOk\":%s,\"humOk\":%s,\"d1\":%u,\"d2\":%u,\"d1Ok\":%s,\"d2Ok\":%s,\"d1Status\":\"%s\",\"d2Status\":\"%s\",\"s1\":%s,\"s2\":%s,\"s1sec\":%lu,\"s2sec\":%lu,\"alarm\":\"%s\",\"alarmOn\":%s,\"i2cDead\":%s,\"i2c1Dead\":%s,\"i2c2Dead\":%s,\"sensor1Detected\":%s,\"sensor2Detected\":%s}",
    now / 1000UL,
    tempBuffer,
    humBuffer,
    getJsonBool(temperatureReadOk),
    getJsonBool(humidityReadOk),
    currentDistance1Mm,
    currentDistance2Mm,
    getJsonBool(distanceSensor1Ok && distance1ReadOk && !distance1TimedOut && !distance1OutOfRange),
    getJsonBool(distanceSensor2Ok && distance2ReadOk && !distance2TimedOut && !distance2OutOfRange),
    getDistanceStatus(distanceSensor1Ok, distance1ReadOk, distance1TimedOut, distance1OutOfRange),
    getDistanceStatus(distanceSensor2Ok, distance2ReadOk, distance2TimedOut, distance2OutOfRange),
    getJsonBool(slotS1Occupied),
    getJsonBool(slotS2Occupied),
    slotS1Occupied ? (now - slotS1StartedAt) / 1000UL : 0UL,
    slotS2Occupied ? (now - slotS2StartedAt) / 1000UL : 0UL,
    getAlarmPatternName(),
    getJsonBool(alarmActive),
    getJsonBool(i2cBusIrrecoverable),
    getJsonBool(i2cBus1Irrecoverable),
    getJsonBool(i2cBus2Irrecoverable),
    getJsonBool(sensor1StableDetected),
    getJsonBool(sensor2StableDetected));
}

bool getPostedULong(AsyncWebServerRequest *request, const char *name, unsigned long &value) {
  if (!request->hasParam(name, true)) {
    return false;
  }

  value = strtoul(request->getParam(name, true)->value().c_str(), nullptr, 10);
  return true;
}

String buildErrorJson(const String &error) {
  String json;
  json.reserve(80 + error.length());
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
    char json[STATUS_JSON_BUFFER_SIZE];
    buildStatusJson(json, sizeof(json));
    request->send(200, "application/json", json);
  });

  server.on("/api/config", HTTP_GET, [](AsyncWebServerRequest *request) {
    char json[CONFIG_JSON_BUFFER_SIZE];
    buildConfigJson(json, sizeof(json));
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
    char json[CONFIG_JSON_BUFFER_SIZE];
    buildConfigJson(json, sizeof(json));
    request->send(200, "application/json", json);
  });

  server.on("/api/config/reset", HTTP_POST, [](AsyncWebServerRequest *request) {
    resetTimerConfigToDefaults();
    char json[CONFIG_JSON_BUFFER_SIZE];
    buildConfigJson(json, sizeof(json));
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
