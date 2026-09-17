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
  webServer.serveStatic("/", LittleFS, "/").setDefaultFile("index.html");
  webServer.begin();
}
