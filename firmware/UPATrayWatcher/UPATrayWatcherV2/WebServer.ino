#if ENABLE_WEB_SERVER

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

void appendJsonBool(String &json, bool value) {
  json += value ? "true" : "false";
}

String buildStatusJson() {
  const unsigned long now = millis();
  String json;
  json.reserve(720);

  json += "{";
  json += "\"uptime\":";
  json += now / 1000UL;
  json += ",\"temp\":";
  json += String(currentTemperature, 1);
  json += ",\"hum\":";
  json += String(currentHumidity, 1);
  json += ",\"tempOk\":";
  appendJsonBool(json, temperatureReadOk);
  json += ",\"humOk\":";
  appendJsonBool(json, humidityReadOk);
  json += ",\"d1\":";
  json += currentDistance1Mm;
  json += ",\"d2\":";
  json += currentDistance2Mm;
  json += ",\"d1Ok\":";
  appendJsonBool(json, distanceSensor1Ok && distance1ReadOk && !distance1TimedOut && !distance1OutOfRange);
  json += ",\"d2Ok\":";
  appendJsonBool(json, distanceSensor2Ok && distance2ReadOk && !distance2TimedOut && !distance2OutOfRange);
  json += ",\"d1Status\":\"";
  json += getDistanceStatus(distanceSensor1Ok, distance1ReadOk, distance1TimedOut, distance1OutOfRange);
  json += "\",\"d2Status\":\"";
  json += getDistanceStatus(distanceSensor2Ok, distance2ReadOk, distance2TimedOut, distance2OutOfRange);
  json += "\",\"s1\":";
  appendJsonBool(json, slotS1Occupied);
  json += ",\"s2\":";
  appendJsonBool(json, slotS2Occupied);
  json += ",\"s1sec\":";
  json += slotS1Occupied ? (now - slotS1StartedAt) / 1000UL : 0UL;
  json += ",\"s2sec\":";
  json += slotS2Occupied ? (now - slotS2StartedAt) / 1000UL : 0UL;
  json += ",\"alarm\":\"";
  json += getAlarmPatternName();
  json += "\",\"alarmOn\":";
  appendJsonBool(json, alarmActive);
  json += ",\"i2cDead\":";
  appendJsonBool(json, i2cBusIrrecoverable);
  json += ",\"i2c1Dead\":";
  appendJsonBool(json, i2cBus1Irrecoverable);
  json += ",\"i2c2Dead\":";
  appendJsonBool(json, i2cBus2Irrecoverable);
  json += ",\"sensor1Detected\":";
  appendJsonBool(json, sensor1StableDetected);
  json += ",\"sensor2Detected\":";
  appendJsonBool(json, sensor2StableDetected);
  json += "}";

  return json;
}

void onWebSocketEvent(AsyncWebSocket *server, AsyncWebSocketClient *client, AwsEventType type, void *arg, uint8_t *data, size_t len) {
  if (type == WS_EVT_CONNECT) {
    client->text(buildStatusJson());
    return;
  }

  if (type != WS_EVT_DATA) {
    return;
  }

  AwsFrameInfo *info = (AwsFrameInfo *)arg;

  if (!info->final || info->index != 0 || info->len != len || info->opcode != WS_TEXT) {
    return;
  }

  if (len == 6 && memcmp(data, "status", 6) == 0) {
    client->text(buildStatusJson());
  }
}

void initWebServer() {
  LittleFS.begin(true);
  WiFi.mode(WIFI_AP);
  WiFi.softAP(WIFI_AP_SSID, WIFI_AP_PASS);

  ws.onEvent(onWebSocketEvent);
  server.addHandler(&ws);

  server.on("/api/status", HTTP_GET, [](AsyncWebServerRequest *request) {
    request->send(200, "application/json", buildStatusJson());
  });

  server.serveStatic("/", LittleFS, "/").setDefaultFile("index.html");

  server.onNotFound([](AsyncWebServerRequest *request) {
    request->send(404, "text/plain", "Not found");
  });

  server.begin();
}

void handleWebServer() {
  ws.cleanupClients();
}

void broadcastStatus() {
  ws.textAll(buildStatusJson());
}

#endif
