#if defined(ENABLE_ONLINE_MODE)

void initializeWiFi() {
  WiFi.mode(WIFI_STA);
  wm.setConfigPortalBlocking(false);
  wm.setConfigPortalTimeout(0);
  wm.setConnectTimeout(30);
  showText(DISPLAY_TEXT_WIFI_INIT);
  Serial.println("WiFi auto-connecting...");
  bool res = wm.autoConnect(wifiAPName.c_str(), WIFI_AP_PASSWORD);

  if (res) {
    Serial.println("WiFi connected");
    wifiConnected = true;
    showText(DISPLAY_TEXT_WIFI_CONNECTED);
  } else {
    Serial.println("WiFi config portal ready");
    wifiConnected = false;
    showText(DISPLAY_TEXT_WIFI_CONFIG);
  }
  delay(1000);
}

void checkWiFiConnection() {
  if (millis() - lastWiFiCheck > 30000) {
    lastWiFiCheck = millis();

    if (WiFi.status() != WL_CONNECTED) {
      wifiConnected = false;

      if (!portalRunning) {
        Serial.println("WiFi disconnected, starting config portal...");
        wm.startConfigPortal(wifiAPName.c_str(), WIFI_AP_PASSWORD);
        portalRunning = true;
        portalStartTime = millis();
      }
    } else {
      if (portalRunning) {
        wm.stopConfigPortal();
        portalRunning = false;
        Serial.println("WiFi connected, config portal stopped");
      }
    }
  }
}

void processWiFiManager() {
  if (portalRunning) {
    wm.process();
  }
}

#else

void initializeWiFi() {}
void checkWiFiConnection() {}
void processWiFiManager() {}

#endif
