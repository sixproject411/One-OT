bool isPortalClient(AsyncWebServerRequest *request) {
  if (!request || !request->client()) return false;
  const IPAddress remote = request->client()->remoteIP();
  return remote[0] == AP_IP[0] && remote[1] == AP_IP[1] && remote[2] == AP_IP[2];
}

void beginLocalWeb() {
  if (!LittleFS.begin(true)) {
    Serial.println("LittleFS mount failed; API remains available");
  }

  webServer.on("/api/reading", HTTP_GET, [](AsyncWebServerRequest *request) {
    JsonDocument doc;
    buildReadingJson(doc);
    AsyncResponseStream *response = request->beginResponseStream("application/json");
    serializeJson(doc, *response);
    request->send(response);
  });

  webServer.on("/config", HTTP_GET, [](AsyncWebServerRequest *request) {
    if (!isPortalClient(request)) {
      request->send(403, "text/plain", "Config portal requires local AP connection");
      return;
    }
    JsonDocument doc;
    doc["ssid"] = stationSsid;
    doc["deviceId"] = deviceId;
    doc["firebaseEmail"] = firebaseEmail;
    String payload;
    serializeJson(doc, payload);
    request->send(200, "application/json", payload);
  });

  webServer.on("/save", HTTP_POST, [](AsyncWebServerRequest *request) {
    if (!isPortalClient(request)) {
      request->send(403, "text/plain", "Config portal requires local AP connection");
      return;
    }
    const String ssid = request->hasParam("ssid", true) ? request->getParam("ssid", true)->value() : "";
    const String password = request->hasParam("password", true) ? request->getParam("password", true)->value() : "";
    const String id = request->hasParam("deviceId", true) ? request->getParam("deviceId", true)->value() : "";
    const String email = request->hasParam("firebaseEmail", true) ? request->getParam("firebaseEmail", true)->value() : "";
    const String fbPassword = request->hasParam("firebasePassword", true) ? request->getParam("firebasePassword", true)->value() : "";
    if (!isValidDeviceId(id)) {
      request->send(400, "text/plain", "Invalid deviceId");
      return;
    }
    savePowerConfig(ssid, password, id, email, fbPassword);
    request->send(200, "text/plain", "Config saved. STA reconnect scheduled.");
  });

  webServer.on("/portal", HTTP_GET, [](AsyncWebServerRequest *request) {
    if (!isPortalClient(request)) {
      request->send(403, "text/plain", "Config portal requires local AP connection");
      return;
    }
    request->send(200, "text/plain", "Config portal is available on this AP. Use /config and POST /save.");
  });

  webServer.on(
    "/update", HTTP_POST,
    [](AsyncWebServerRequest *request) {
      if (!isPortalClient(request) || otaUploadRejected) {
        request->send(403, "text/plain", "OTA requires local AP connection");
        otaUploadRejected = false;
        return;
      }
      const bool success = !Update.hasError();
      request->send(success ? 200 : 500, "text/plain", success ? "OTA complete. Rebooting." : "OTA failed.");
      if (success) {
        otaRestartPending = true;
        otaRestartAt = millis() + 1000UL;
      }
    },
    [](AsyncWebServerRequest *request, const String &filename, size_t index, uint8_t *data, size_t len, bool final) {
      if (index == 0) {
        otaUploadRejected = !isPortalClient(request);
        if (otaUploadRejected) return;
        Serial.printf("OTA start: %s\n", filename.c_str());
        if (!Update.begin(UPDATE_SIZE_UNKNOWN, U_FLASH)) {
          Update.printError(Serial);
          otaUploadRejected = true;
        }
      }
      if (otaUploadRejected) return;
      if (len > 0 && Update.write(data, len) != len) Update.printError(Serial);
      if (final && !Update.end(true)) Update.printError(Serial);
    });

  webServer.serveStatic("/", LittleFS, "/").setDefaultFile("index.html");
  webServer.begin();
}
