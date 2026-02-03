#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "MyDevice-Setup";
  config.apPassword = "12345678";
  config.enableConfigPortal = true;
  config.configPortalTimeoutSec = 180;
  config.portalTimeoutAction = PORTAL_REOPEN_LOOP;

  wifiManager.onWiFiConnect([]() {
    Serial.println("WiFi Connected!");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
  });

  wifiManager.onConfigModeStart([](String ip) {
    Serial.println("Config Portal Started");
    Serial.println("Connect to AP: MyDevice-Setup");
    Serial.println("Password: 12345678");
    Serial.print("Open browser: http://");
    Serial.println(ip);
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("Config Portal Closed - Credentials Saved");
  });

  wifiManager.onConfigModeTimeout([]() {
    Serial.println("Config Portal Timeout - Reopening...");
  });

  wifiManager.begin(config);
}

void loop() {
  wifiManager.loop();
}
