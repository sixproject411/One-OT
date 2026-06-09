void IRAM_ATTR onPortalButtonIsr() {
  unsigned long now = millis();
  if (now - lastPortalIsrMs < PORTAL_ISR_DEBOUNCE_MS) {
    return;
  }
  lastPortalIsrMs = now;
  portalRequested = true;
}

void initHardware() {
  pinMode(WIFI_LED_PIN, OUTPUT);
  pinMode(PORTAL_BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PORTAL_BUTTON_PIN), onPortalButtonIsr, FALLING);
  digitalWrite(WIFI_LED_PIN, WIFI_LED_OFF_LEVEL);
}

void updateWifiIndicator() {
  bool isConnected = wifiManager.isWiFiConnected() && wifiManager.isInternetConnected();
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}
