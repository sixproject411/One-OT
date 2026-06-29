static AsyncWebServer configServer(80);
static DNSServer dnsServer;
static bool configPortalRunning = false;
static bool configPortalRestartPending = false;
static bool configPortalLedOverride = false;
static bool otaFilesystemTooLarge = false;
static unsigned long configPortalStartedAt = 0;
static unsigned long configPortalRestartAt = 0;
static unsigned long configButtonPressedAt = 0;
static bool configButtonWasPressed = false;
static unsigned long configButtonLastLogSec = 0;

static bool isConfigButtonPressed() {
  return digitalRead(PIN_CONFIG_BUTTON) == LOW;
}

static void scheduleConfigPortalRestart(unsigned long delayMs, const char *reason) {
  configPortalRestartPending = true;
  configPortalRestartAt = millis() + delayMs;
  Serial.printf("PORTAL: restart scheduled| reason: %s\n", reason);
}

static String getPortalChipSuffix() {
  uint32_t suffix = static_cast<uint32_t>(ESP.getEfuseMac() & 0xFFFFFF);
  char buf[7];
  snprintf(buf, sizeof(buf), "%06lX", static_cast<unsigned long>(suffix));
  return String(buf);
}

static String getPortalSsid() {
  return String(CONFIG_PORTAL_AP_SSID_PREFIX) + "-Bridge-" + getPortalChipSuffix();
}

static void setPortalRequestFlag(bool enabled) {
  Preferences prefs;
  prefs.begin("mesh-cfg", false);
  prefs.putBool("cfgPortal", enabled);
  prefs.end();
}

static void clearBridgeConfigNamespaces() {
  meshPrefs.begin("mesh-cfg", false);
  meshPrefs.clear();
  meshPrefs.end();

  bridgePrefs.begin("upa-reset", false);
  bridgePrefs.clear();
  bridgePrefs.end();
}

void initConfigButton() {
  pinMode(PIN_CONFIG_BUTTON, INPUT_PULLUP);
  pinMode(PIN_CONFIG_LED, OUTPUT);
  digitalWrite(PIN_CONFIG_LED, LOW);
}

bool shouldStartConfigPortal() {
  Preferences prefs;
  prefs.begin("mesh-cfg", false);
  bool requested = prefs.getBool("cfgPortal", false);
  if (requested) {
    prefs.putBool("cfgPortal", false);
  }
  prefs.end();
  return requested;
}

bool configPortalActive() {
  return configPortalRunning;
}

static String buildBridgeConfigJson() {
  FirebaseJson json;
  json.set("prefix", meshPrefix);
  json.set("pass", meshPassword);
  json.set("port", meshPort);
  json.set("chan", meshChannel);
  json.set("staSsid", stationSsid);
  json.set("staPass", stationPassword);
  json.set("bridgeDevId", bridgeDevId);

  String payload;
  json.toString(payload, false);
  return payload;
}

static bool parseUnsignedValue(AsyncWebServerRequest *request, const char *name, unsigned long &out) {
  if (!request->hasParam(name, true)) {
    return false;
  }

  String value = request->getParam(name, true)->value();
  value.trim();
  if (value.length() == 0) {
    return false;
  }

  out = static_cast<unsigned long>(value.toInt());
  return true;
}

static String buildOtaPage(const char *title) {
  String html;
  html.reserve(3200);
  html += "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\" /><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" /><title>";
  html += title;
  html += " OTA</title><link rel=\"stylesheet\" href=\"/style.css\" /></head><body><main class=\"page\"><section class=\"card\"><h1>";
  html += title;
  html += " OTA Update</h1><p class=\"muted\">Pisahkan upload firmware dan filesystem agar tidak tertukar.</p><form id=\"firmware-form\"><h2 style=\"margin:0 0 12px;font-size:18px\">Firmware</h2><label>Firmware File<input id=\"firmware-file\" name=\"firmware\" type=\"file\" accept=\".bin\" required /></label><button type=\"submit\">Upload Firmware</button></form><form id=\"filesystem-form\" style=\"margin-top:20px\"><h2 style=\"margin:0 0 12px;font-size:18px\">Filesystem</h2><label>LittleFS File<input id=\"filesystem-file\" name=\"filesystem\" type=\"file\" accept=\".littlefs.bin,.spiffs.bin\" required /></label><button type=\"submit\">Upload Filesystem</button></form><div style=\"display:grid;gap:12px;margin-top:20px\"><button type=\"button\" onclick=\"window.location.href='/index.html'\" style=\"background:#475569\">Back to Config</button></div><p id=\"status\" class=\"muted\"></p></section></main><script>const status=document.getElementById('status');async function uploadTo(endpoint,file,message){if(!file){status.textContent='Please choose a file first.';return;}const data=new FormData();data.append('update',file);status.textContent=message;const response=await fetch(endpoint,{method:'POST',body:data});if(!response.ok){status.textContent=`Error ${response.status}: ${await response.text()}`;}else{status.textContent=await response.text();}}document.getElementById('firmware-form').addEventListener('submit',async(event)=>{event.preventDefault();await uploadTo('/update/firmware',document.getElementById('firmware-file').files[0],'Uploading firmware...');});document.getElementById('filesystem-form').addEventListener('submit',async(event)=>{event.preventDefault();await uploadTo('/update/filesystem',document.getElementById('filesystem-file').files[0],'Uploading filesystem...');});</script></body></html>";
  return html;
}

static void setupBridgeConfigRoutes() {
  configServer.on("/", HTTP_GET, [](AsyncWebServerRequest *request) {
    request->redirect("/index.html");
  });

  configServer.on("/config", HTTP_GET, [](AsyncWebServerRequest *request) {
    request->send(200, "application/json", buildBridgeConfigJson());
  });

  configServer.on("/save", HTTP_POST, [](AsyncWebServerRequest *request) {
    String prefix = request->hasParam("prefix", true) ? request->getParam("prefix", true)->value() : "";
    String pass = request->hasParam("pass", true) ? request->getParam("pass", true)->value() : "";
    String bridgeDevIdValue = request->hasParam("bridgeDevId", true) ? request->getParam("bridgeDevId", true)->value() : "";
    String staSsidValue = request->hasParam("staSsid", true) ? request->getParam("staSsid", true)->value() : "";
    String staPassValue = request->hasParam("staPass", true) ? request->getParam("staPass", true)->value() : "";
    unsigned long portValue = 0;
    unsigned long channelValue = 0;

    prefix.trim();
    pass.trim();
    bridgeDevIdValue.trim();

    if (prefix.length() == 0 || pass.length() == 0 || !isBridgeDevIdValid(bridgeDevIdValue) || !parseUnsignedValue(request, "port", portValue) || !parseUnsignedValue(request, "chan", channelValue) || portValue == 0 || channelValue == 0 || channelValue > 13) {
      request->send(400, "text/plain", "Invalid config payload");
      return;
    }

    meshPrefs.begin("mesh-cfg", false);
    meshPrefs.putString("prefix", prefix);
    meshPrefs.putString("pass", pass);
    meshPrefs.putUInt("port", static_cast<uint32_t>(portValue));
    meshPrefs.putUChar("chan", static_cast<uint8_t>(channelValue));
    meshPrefs.putString("bridgeDevId", bridgeDevIdValue);
    meshPrefs.putString("staSsid", staSsidValue);
    meshPrefs.putString("staPass", staPassValue);
    meshPrefs.end();

    loadMeshPrefs();

    request->send(200, "text/plain", "Config saved. Bridge rebooting...");
    scheduleConfigPortalRestart(1000UL, "bridge config saved");
  });

  configServer.on("/exit", HTTP_GET, [](AsyncWebServerRequest *request) {
    request->send(200, "text/plain", "Exiting config portal. Rebooting...");
    scheduleConfigPortalRestart(250UL, "portal exit");
  });

  configServer.on("/ota", HTTP_GET, [](AsyncWebServerRequest *request) {
    request->send(200, "text/html", buildOtaPage("UPA Bridge"));
  });

  configServer.on(
    "/update/firmware", HTTP_POST,
    [](AsyncWebServerRequest *request) {
      bool success = !Update.hasError();
      request->send(success ? 200 : 500, "text/plain", success ? "Firmware update complete. Bridge rebooting..." : "Firmware update failed. Check serial log.");
      if (success) {
        scheduleConfigPortalRestart(1000UL, "bridge firmware ota applied");
      }
    },
    [](AsyncWebServerRequest *request, const String &filename, size_t index, uint8_t *data, size_t len, bool final) {
      if (otaFilesystemTooLarge) return;
      if (index == 0) {
        Serial.printf("OTA: start| type: firmware| file: %s\n", filename.c_str());
        if (!Update.begin(UPDATE_SIZE_UNKNOWN, U_FLASH)) {
          Update.printError(Serial);
        }
      }

      if (len > 0 && Update.write(data, len) != len) {
        Update.printError(Serial);
      }

      if (final) {
        if (Update.end(true)) {
          Serial.printf("OTA: success| type: firmware| file: %s| bytes: %u\n", filename.c_str(), static_cast<unsigned>(index + len));
        } else {
          Update.printError(Serial);
        }
      }
    });

  configServer.on(
    "/update/filesystem", HTTP_POST,
    [](AsyncWebServerRequest *request) {
      if (otaFilesystemTooLarge) {
        otaFilesystemTooLarge = false;
        request->send(413, "text/plain", "File too large. Reduce image size or switch partition.");
        return;
      }
      bool success = !Update.hasError();
      request->send(success ? 200 : 500, "text/plain", success ? "Filesystem update complete. Bridge rebooting..." : "Filesystem update failed. Check serial log.");
      if (success) {
        scheduleConfigPortalRestart(1000UL, "bridge filesystem ota applied");
      }
    },
    [](AsyncWebServerRequest *request, const String &filename, size_t index, uint8_t *data, size_t len, bool final) {
      if (otaFilesystemTooLarge) return;
      if (index == 0) {
        Serial.printf("OTA: start| type: filesystem| file: %s\n", filename.c_str());
        size_t totalSize = request->contentLength();
        if (totalSize == 0) {
          totalSize = LittleFS.totalBytes();
        }
        Serial.printf("OTA: size check| type: filesystem| fileBytes: %u| partitionBytes: %u\n", static_cast<unsigned>(totalSize), static_cast<unsigned>(LittleFS.totalBytes()));
        if (totalSize > LittleFS.totalBytes()) {
          Serial.printf("OTA: rejected| type: filesystem| fileBytes: %u| partitionBytes: %u\n", static_cast<unsigned>(totalSize), static_cast<unsigned>(LittleFS.totalBytes()));
          otaFilesystemTooLarge = true;
          return;
        }
        if (!Update.begin(totalSize, U_SPIFFS)) {
          Update.printError(Serial);
        }
      }

      if (len > 0 && Update.write(data, len) != len) {
        Update.printError(Serial);
      }

      if (final) {
        if (Update.end(true)) {
          Serial.printf("OTA: success| type: filesystem| file: %s| bytes: %u\n", filename.c_str(), static_cast<unsigned>(index + len));
        } else {
          Update.printError(Serial);
        }
      }
    });

  configServer.serveStatic("/", LittleFS, "/").setDefaultFile("index.html");
  configServer.onNotFound([](AsyncWebServerRequest *request) {
    request->redirect("/index.html");
  });
}

void startConfigPortal() {
  if (configPortalRunning) {
    return;
  }

  WiFi.persistent(false);
  WiFi.disconnect(true, true);
  delay(100);
  WiFi.mode(WIFI_AP);

  String apSsid = getPortalSsid();
  WiFi.softAP(apSsid.c_str());
  dnsServer.start();

  if (!LittleFS.begin(true)) {
    Serial.println("PORTAL: LittleFS mount| status: FAIL");
  }

  setupBridgeConfigRoutes();
  configServer.begin();
  configPortalRunning = true;
  configPortalStartedAt = millis();

  Serial.printf("PORTAL: AP started| role: bridge| ssid: %s| ip: %s\n", apSsid.c_str(), WiFi.softAPIP().toString().c_str());
}

void updateConfigLed(unsigned long now) {
  if (!configPortalRunning) {
    return;
  }

  if (configPortalLedOverride) {
    digitalWrite(PIN_CONFIG_LED, LOW);
    return;
  }

  digitalWrite(PIN_CONFIG_LED, ((now / 150UL) % 2) == 0 ? HIGH : LOW);
}

void updateConfigPortal(unsigned long now) {
  if (configPortalRunning) {
    dnsServer.processNextRequest();
  }

  if (configPortalRestartPending && static_cast<long>(now - configPortalRestartAt) >= 0) {
    ESP.restart();
    return;
  }

  if (configPortalRunning && !configPortalRestartPending && now - configPortalStartedAt >= CONFIG_PORTAL_TIMEOUT_MS) {
    scheduleConfigPortalRestart(250UL, "bridge portal timeout");
  }
}

void buttonTask(void *param) {
  (void)param;

  for (;;) {
    unsigned long now = millis();
    handleConfigButton(now);

    if (configPortalActive()) {
      updateConfigLed(now);
      updateConfigPortal(now);
    }

    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

void handleConfigButton(unsigned long now) {
  if (configPortalRestartPending && static_cast<long>(now - configPortalRestartAt) >= 0) {
    ESP.restart();
    return;
  }

  bool pressed = isConfigButtonPressed();

  if (pressed && !configButtonWasPressed) {
    configButtonPressedAt = now;
    configButtonLastLogSec = 0;
    Serial.println("BTN: state: pressed| heldMs: 0");
  } else if (!pressed && configButtonWasPressed) {
    unsigned long heldMs = now - configButtonPressedAt;
    configPortalLedOverride = false;

    if (configPortalRunning) {
      if (heldMs >= CONFIG_BTN_PRESS_AP_MS) {
        Serial.printf("BTN: state: released| heldMs: %lu| action: exit portal\n", heldMs);
        scheduleConfigPortalRestart(250UL, "exit portal");
      } else {
        Serial.printf("BTN: state: released| heldMs: %lu| action: ignored| mode: portal\n", heldMs);
      }
    } else if (heldMs >= CONFIG_BTN_PRESS_RESET_MS) {
      Serial.printf("BTN: state: released| heldMs: %lu| action: factory reset\n", heldMs);
      clearBridgeConfigNamespaces();
      scheduleConfigPortalRestart(250UL, "bridge factory reset");
    } else if (heldMs >= CONFIG_BTN_PRESS_AP_MS) {
      Serial.printf("BTN: state: released| heldMs: %lu| action: enter portal\n", heldMs);
      setPortalRequestFlag(true);
      scheduleConfigPortalRestart(250UL, "bridge enter portal");
    } else {
      Serial.printf("BTN: state: released| heldMs: %lu| action: ignored\n", heldMs);
    }

    digitalWrite(PIN_CONFIG_LED, LOW);
  } else if (pressed) {
    unsigned long heldMs = now - configButtonPressedAt;
    unsigned long heldSec = heldMs / 1000UL;
    if (heldSec != configButtonLastLogSec) {
      configButtonLastLogSec = heldSec;
      Serial.printf("BTN: state: held| heldSec: %lu| mode: %s\n", heldSec, configPortalRunning ? "portal" : "runtime");
    }
    if (configPortalRunning && heldMs >= CONFIG_BTN_PRESS_AP_MS) {
      configPortalLedOverride = true;
      digitalWrite(PIN_CONFIG_LED, LOW);
    } else if (heldMs >= CONFIG_BTN_PRESS_RESET_MS) {
      configPortalLedOverride = false;
      digitalWrite(PIN_CONFIG_LED, ((now / 100UL) % 2) == 0 ? HIGH : LOW);
    } else if (heldMs >= CONFIG_BTN_PRESS_AP_MS) {
      configPortalLedOverride = false;
      digitalWrite(PIN_CONFIG_LED, ((now / 250UL) % 2) == 0 ? HIGH : LOW);
    } else {
      configPortalLedOverride = false;
      digitalWrite(PIN_CONFIG_LED, LOW);
    }
  }

  configButtonWasPressed = pressed;
}
