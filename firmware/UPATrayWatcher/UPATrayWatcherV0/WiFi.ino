WiFiManager wm;

bool wifiConfigMode = false;
bool wifiConnected = false;
unsigned long lastWiFiCheck = 0;
unsigned long lastReconnectAttempt = 0;

void initWiFi() {
#ifdef DEBUG_MODE
  Serial.println(F("===================================="));
  Serial.println(F("WiFi Initialization"));
  Serial.print(F("AP: "));
  Serial.println(WIFI_AP_NAME);
#endif

  WiFi.mode(WIFI_STA);
  
  wm.setConfigPortalBlocking(false);
  wm.setConfigPortalTimeout(WIFI_CONFIG_PORTAL_TIMEOUT);
  wm.setAPCallback(configModeCallback);
  wm.setSaveConfigCallback(saveConfigCallback);
  
  if(wm.autoConnect(WIFI_AP_NAME, WIFI_AP_PASSWORD)) {
    wifiConnected = true;
#ifdef DEBUG_MODE
    Serial.println(F("Connected!"));
    Serial.print(F("IP: "));
    Serial.println(WiFi.localIP());
    Serial.print(F("RSSI: "));
    Serial.print(WiFi.RSSI());
    Serial.println(F(" dBm"));
#endif
  } else {
    wifiConfigMode = true;
#ifdef DEBUG_MODE
    Serial.println(F("Config Portal Active"));
#endif
  }
  
#ifdef DEBUG_MODE
  Serial.println(F("===================================="));
#endif
}

void updateWiFi() {
  wm.process();
  
  if (millis() - lastWiFiCheck >= WIFI_STATUS_CHECK_INTERVAL) {
    lastWiFiCheck = millis();
    checkWiFiStatus();
  }
}

void checkWiFiStatus() {
  bool currentStatus = (WiFi.status() == WL_CONNECTED);
  
  if (wifiConnected && !currentStatus) {
    wifiConnected = false;
#ifdef DEBUG_MODE
    Serial.println(F("WiFi Disconnected!"));
#endif
  } else if (!wifiConnected && currentStatus) {
    wifiConnected = true;
#ifdef DEBUG_MODE
    Serial.println(F("WiFi Reconnected!"));
    Serial.print(F("IP: "));
    Serial.println(WiFi.localIP());
#endif
  }
  
  if (!wifiConnected && !wifiConfigMode) {
    if (millis() - lastReconnectAttempt >= WIFI_RECONNECT_INTERVAL) {
      lastReconnectAttempt = millis();
      attemptReconnect();
    }
  }
}

void attemptReconnect() {
#ifdef DEBUG_MODE
  Serial.println(F("Reconnecting..."));
#endif
  WiFi.reconnect();
}

bool isWiFiConnected() {
  return wifiConnected;
}

int getWiFiRSSI() {
  return wifiConnected ? WiFi.RSSI() : 0;
}

String getDeviceIP() {
  return wifiConnected ? WiFi.localIP().toString() : "0.0.0.0";
}

void resetWiFiSettings() {
#ifdef DEBUG_MODE
  Serial.println(F("Resetting WiFi..."));
#endif
  wm.resetSettings();
  delay(1000);
  ESP.restart();
}

void configModeCallback(WiFiManager *myWiFiManager) {
  wifiConfigMode = true;
#ifdef DEBUG_MODE
  Serial.println(F("Config Mode"));
  Serial.print(F("AP IP: "));
  Serial.println(WiFi.softAPIP());
#endif
}

void saveConfigCallback() {
#ifdef DEBUG_MODE
  Serial.println(F("WiFi Saved! Restarting..."));
#endif
  delay(1000);
  ESP.restart();
}

void printWiFiInfo() {
#ifdef DEBUG_MODE
  Serial.println(F("===================================="));
  Serial.println(F("WiFi Info"));
  Serial.print(F("Status: "));
  Serial.println(wifiConnected ? F("Connected") : F("Disconnected"));
  
  if (wifiConnected) {
    Serial.print(F("SSID: "));
    Serial.println(WiFi.SSID());
    Serial.print(F("IP: "));
    Serial.println(WiFi.localIP());
    Serial.print(F("RSSI: "));
    Serial.print(WiFi.RSSI());
    Serial.println(F(" dBm"));
    Serial.print(F("MAC: "));
    Serial.println(WiFi.macAddress());
  }
  
  Serial.print(F("Device ID: "));
  Serial.println(DEVICE_ID);
  Serial.print(F("Name: "));
  Serial.println(DEVICE_NAME);
  Serial.print(F("Location: "));
  Serial.println(DEVICE_LOCATION);
  Serial.println(F("===================================="));
#endif
}
