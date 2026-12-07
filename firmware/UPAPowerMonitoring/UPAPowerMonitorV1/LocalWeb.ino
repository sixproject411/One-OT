const char CONFIG_PAGE[] PROGMEM = R"HTML(<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Configure WiFi</title><style>body{font-family:system-ui;max-width:28rem;margin:2rem auto;padding:1rem}label,input,button{display:block;width:100%;box-sizing:border-box;margin:.75rem 0}input,button{padding:.7rem}.danger{background:#b91c1c;color:#fff;border:none;border-radius:6px;cursor:pointer;margin-top:1.5rem}</style><h1>Configure WiFi</h1><form method="post" action="/save"><label>SSID<input name="ssid" required></label><label>Password<input name="password" type="password"></label><button type="submit">Save and reboot</button></form><form method="post" action="/api/reboot" onsubmit="return confirm('Reboot ESP sekarang?')"><button type="submit" class="danger">Reboot ESP</button></form></html>)HTML";

bool isPortalClient(AsyncWebServerRequest *request) {
  if (!portalMode || !request || !request->client()) return false;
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

  webServer.on("/api/reboot", HTTP_POST, [](AsyncWebServerRequest *request) {
    diagnosticsNoteRestart("local web reboot");
    request->send(200, "text/plain", "Rebooting device...");
    scheduleRestart(1000UL);
  });

  webServer.on("/config", HTTP_GET, [](AsyncWebServerRequest *request) {
    if (!isPortalClient(request)) {
      request->send(403, "text/plain", "Config portal requires local AP connection");
      return;
    }
    request->send(200, "text/html", CONFIG_PAGE);
  });

  webServer.on("/save", HTTP_POST, [](AsyncWebServerRequest *request) {
    if (!isPortalClient(request)) {
      request->send(403, "text/plain", "Config portal requires local AP connection");
      return;
    }
    const String ssid = request->hasParam("ssid", true) ? request->getParam("ssid", true)->value() : "";
    const String password = request->hasParam("password", true) ? request->getParam("password", true)->value() : "";
    if (ssid.length() == 0) {
      request->send(400, "text/plain", "SSID is required");
      return;
    }
    savePowerConfig(ssid, password);
    request->send(200, "text/plain", "WiFi config saved. Rebooting.");
    scheduleRestart(1000UL);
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
        scheduleRestart(1000UL);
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
