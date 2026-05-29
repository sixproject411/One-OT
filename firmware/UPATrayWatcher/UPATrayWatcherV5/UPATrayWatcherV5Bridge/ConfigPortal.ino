static AsyncWebServer configServer(80);
static bool configPortalRunning = false;
static bool configPortalRestartPending = false;
static bool configPortalLedOverride = false;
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
  Serial.printf("[PORTAL] restart scheduled: %s\n", reason);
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

static bool isFilesystemUpdateFilename(const String &filename) {
  return filename.endsWith(".littlefs.bin") || filename.endsWith(".spiffs.bin");
}

static String buildOtaPage(const char *title) {
  String html;
  html.reserve(2200);
  html += "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\" /><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" /><title>";
  html += title;
  html += " OTA</title><link rel=\"stylesheet\" href=\"/style.css\" /></head><body><main class=\"page\"><section class=\"card\"><h1>";
  html += title;
  html += " OTA Update</h1><p class=\"muted\">Upload firmware <code>.bin</code> atau filesystem image <code>.littlefs.bin</code>.</p><form id=\"ota-form\"><label>OTA File<input id=\"ota-file\" name=\"update\" type=\"file\" accept=\".bin,.littlefs.bin,.spiffs.bin\" required /></label><button type=\"submit\">Upload and Reboot</button><button type=\"button\" onclick=\"window.location.href='/index.html'\" style=\"background:#475569\">Back to Config</button></form><p id=\"status\" class=\"muted\"></p></section></main><script>const form=document.getElementById('ota-form');const fileInput=document.getElementById('ota-file');const status=document.getElementById('status');form.addEventListener('submit',async(event)=>{event.preventDefault();if(!fileInput.files.length){status.textContent='Please choose a file first.';return;}const data=new FormData();data.append('update',fileInput.files[0]);status.textContent='Uploading OTA image...';const response=await fetch('/update',{method:'POST',body:data});status.textContent=await response.text();});</script></body></html>";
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
    String staSsidValue = request->hasParam("staSsid", true) ? request->getParam("staSsid", true)->value() : "";
    String staPassValue = request->hasParam("staPass", true) ? request->getParam("staPass", true)->value() : "";
    unsigned long portValue = 0;
    unsigned long channelValue = 0;

    prefix.trim();
    pass.trim();

    if (prefix.length() == 0 || pass.length() == 0 || !parseUnsignedValue(request, "port", portValue) || !parseUnsignedValue(request, "chan", channelValue) || portValue == 0 || channelValue == 0 || channelValue > 13) {
      request->send(400, "text/plain", "Invalid config payload");
      return;
    }

    meshPrefs.begin("mesh-cfg", false);
    meshPrefs.putString("prefix", prefix);
    meshPrefs.putString("pass", pass);
    meshPrefs.putUInt("port", static_cast<uint32_t>(portValue));
    meshPrefs.putUChar("chan", static_cast<uint8_t>(channelValue));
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
    "/update", HTTP_POST,
    [](AsyncWebServerRequest *request) {
      bool success = !Update.hasError();
      request->send(success ? 200 : 500, "text/plain", success ? "OTA update complete. Bridge rebooting..." : "OTA update failed. Check serial log.");
      if (success) {
        scheduleConfigPortalRestart(1000UL, "bridge ota applied");
      }
    },
    [](AsyncWebServerRequest *request, const String &filename, size_t index, uint8_t *data, size_t len, bool final) {
      if (index == 0) {
        int command = isFilesystemUpdateFilename(filename) ? U_SPIFFS : U_FLASH;
        Serial.printf("[OTA] start %s target=%s\n", filename.c_str(), command == U_SPIFFS ? "filesystem" : "firmware");
        if (!Update.begin(UPDATE_SIZE_UNKNOWN, command)) {
          Update.printError(Serial);
        }
      }

      if (len > 0 && Update.write(data, len) != len) {
        Update.printError(Serial);
      }

      if (final) {
        if (Update.end(true)) {
          Serial.printf("[OTA] success %s (%u bytes)\n", filename.c_str(), static_cast<unsigned>(index + len));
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

  if (!LittleFS.begin(true)) {
    Serial.println("[PORTAL] LittleFS mount failed");
  }

  setupBridgeConfigRoutes();
  configServer.begin();
  configPortalRunning = true;
  configPortalStartedAt = millis();

  Serial.printf("[PORTAL] Bridge AP started: %s IP=%s\n", apSsid.c_str(), WiFi.softAPIP().toString().c_str());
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
  if (configPortalRestartPending && static_cast<long>(now - configPortalRestartAt) >= 0) {
    ESP.restart();
    return;
  }

  if (configPortalRunning && !configPortalRestartPending && now - configPortalStartedAt >= CONFIG_PORTAL_TIMEOUT_MS) {
    scheduleConfigPortalRestart(250UL, "bridge portal timeout");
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
    Serial.println("[BTN] pressed");
  } else if (!pressed && configButtonWasPressed) {
    unsigned long heldMs = now - configButtonPressedAt;
    configPortalLedOverride = false;

    if (configPortalRunning) {
      if (heldMs >= CONFIG_BTN_PRESS_AP_MS) {
        Serial.printf("[BTN] released after %lums, exit portal\n", heldMs);
        scheduleConfigPortalRestart(250UL, "exit portal");
      } else {
        Serial.printf("[BTN] released after %lums, ignored (portal)\n", heldMs);
      }
    } else if (heldMs >= CONFIG_BTN_PRESS_RESET_MS) {
      Serial.printf("[BTN] released after %lums, factory reset\n", heldMs);
      clearBridgeConfigNamespaces();
      scheduleConfigPortalRestart(250UL, "bridge factory reset");
    } else if (heldMs >= CONFIG_BTN_PRESS_AP_MS) {
      Serial.printf("[BTN] released after %lums, enter portal\n", heldMs);
      setPortalRequestFlag(true);
      scheduleConfigPortalRestart(250UL, "bridge enter portal");
    } else {
      Serial.printf("[BTN] released after %lums, ignored\n", heldMs);
    }

    digitalWrite(PIN_CONFIG_LED, LOW);
  } else if (pressed) {
    unsigned long heldMs = now - configButtonPressedAt;
    unsigned long heldSec = heldMs / 1000UL;
    if (heldSec != configButtonLastLogSec) {
      configButtonLastLogSec = heldSec;
      Serial.printf("[BTN] held %lus\n", heldSec);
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
