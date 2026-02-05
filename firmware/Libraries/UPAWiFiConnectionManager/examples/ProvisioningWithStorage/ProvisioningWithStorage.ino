#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);

  wifiManager.enableStorage("upa");
  wifiManager.setRestartOnSave(true);

  UPAWiFiConnectionManager::Config config;
  config.apName = "UPA-Provision";
  config.apPassword = "setuppass";
  config.enableConfigPortal = true;
  config.autoStartPortalOnBegin = true;
  config.portalTimeoutAction = PORTAL_REOPEN_LOOP;
  config.disconnectTimeoutAction = DISCONNECT_OPEN_PORTAL;
  config.offlineTimeoutAction = OFFLINE_RETRY_ONLY;

  if (wifiManager.hasStoredCredentials()) {
    Serial.print("Stored SSID: ");
    Serial.println(wifiManager.loadStoredSSID());
  } else {
    Serial.println("No stored credentials");
  }

  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onWiFiDisconnect([]() {
    Serial.println("EVENT: WiFi Disconnected");
  });

  wifiManager.onConfigModeStart([](String ip) {
    Serial.print("Config Portal IP: ");
    Serial.println(ip);
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("Config Portal Ended");
  });

  wifiManager.onCredentialsSaved([](const String& ssid, const String& pass) {
    Serial.print("Saved SSID: ");
    Serial.println(ssid);
    Serial.print("Saved PASS: ");
    Serial.println(pass);
  });

  wifiManager.begin(config);
}

void loop() {
  wifiManager.loop();
}
