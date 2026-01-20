WiFiManager wm;

bool wifiConfigMode = false;
bool wifiConnected = false;
unsigned long lastWiFiCheck = 0;
unsigned long lastReconnectAttempt = 0;

void initWiFi() {
  WiFi.mode(WIFI_STA);
  
  wm.setConfigPortalBlocking(false);
  wm.setConfigPortalTimeout(WIFI_CONFIG_PORTAL_TIMEOUT);
  wm.setAPCallback(configModeCallback);
  wm.setSaveConfigCallback(saveConfigCallback);
  
  if(wm.autoConnect(WIFI_AP_NAME, WIFI_AP_PASSWORD)) {
    wifiConnected = true;
    Serial.print(F("WiFi: Connected | "));
    Serial.println(WiFi.localIP());
  } else {
    wifiConfigMode = true;
    Serial.println(F("WiFi: Config Portal Active"));
  }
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
    Serial.println(F("WiFi: Disconnected"));
  } else if (!wifiConnected && currentStatus) {
    wifiConnected = true;
    Serial.print(F("WiFi: Reconnected | "));
    Serial.println(WiFi.localIP());
  }
  
  if (!wifiConnected && !wifiConfigMode) {
    if (millis() - lastReconnectAttempt >= WIFI_RECONNECT_INTERVAL) {
      lastReconnectAttempt = millis();
      attemptReconnect();
    }
  }
}

void attemptReconnect() {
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
  Serial.println(F("WiFi: Resetting..."));
  wm.resetSettings();
  delay(1000);
  ESP.restart();
}

void configModeCallback(WiFiManager *myWiFiManager) {
  wifiConfigMode = true;
  Serial.print(F("WiFi: AP Mode | "));
  Serial.println(WiFi.softAPIP());
}

void saveConfigCallback() {
  Serial.println(F("WiFi: Saved | Restarting..."));
  delay(1000);
  ESP.restart();
}

void printWiFiInfo() {
  Serial.print(F("WiFi: "));
  Serial.println(wifiConnected ? F("Connected") : F("Disconnected"));
  
  if (wifiConnected) {
    Serial.print(F("IP: "));
    Serial.print(WiFi.localIP());
    Serial.print(F(" | RSSI: "));
    Serial.print(WiFi.RSSI());
    Serial.println(F(" dBm"));
  }
  
  Serial.print(F("Device: "));
  Serial.print(DEVICE_NAME);
  Serial.print(F(" | "));
  Serial.println(DEVICE_LOCATION);
}
