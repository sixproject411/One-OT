void setupWiFiManager(bool provisioning) {
  wifiConfig.apName = WIFI_AP_NAME;
  wifiConfig.apPassword = WIFI_AP_PASSWORD;
  wifiConfig.internetCheckIntervalMs = 5000;
  wifiConfig.maxDisconnectMsBeforePortal = 60000;
  wifiConfig.configPortalTimeoutSec = 0;
  wifiConfig.portalTimeoutAction = PORTAL_RETRY_ONLY;
  wifiConfig.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  wifiConfig.offlineTimeoutAction = OFFLINE_RETRY_ONLY;
  wifiConfig.forceWiFiStaMode = provisioning;
  wifiConfig.enableAutoRetry = false;
  wifiConfig.enableAutoConnect = false;
  wifiConfig.startPortalOnDisconnect = false;
  wifiConfig.startPortalOnOffline = false;
  wifiConfig.startPortalOnDemandOnly = true;
  wifiConfig.autoStartPortalOnBegin = provisioning;
  wifiConfig.enableConfigPortal = true;

  wifiManager.onWiFiConnect([]() {
    Serial.println("WiFi connected");
  });
  wifiManager.onWiFiDisconnect([]() {
    Serial.println("WiFi disconnected");
  });
  wifiManager.onInternetAvailable([]() {
    Serial.println("Internet available");
  });
  wifiManager.onInternetLost([]() {
    Serial.println("Internet lost");
  });
  wifiManager.onConfigModeStart([](String ssid) {
    Serial.println(String("Config portal: ") + ssid);
  });
  wifiManager.onConfigModeEnd([]() {
    Serial.println("Config portal closed");
  });
  wifiManager.onConfigModeStartFailed([]() {
    Serial.println("Config portal start failed");
  });
  wifiManager.onConfigModeTimeout([]() {
    Serial.println("Config portal timeout");
  });

  wifiManager.begin(wifiConfig);
}

void runWiFiManager() {
  wifiManager.loop();
}
