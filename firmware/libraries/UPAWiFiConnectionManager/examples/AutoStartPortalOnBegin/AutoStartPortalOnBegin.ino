#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "AutoPortal-Setup";
  config.apPassword = "portal123";
  config.enableConfigPortal = true;
  config.autoStartPortalOnBegin = true;
  config.startPortalOnDemandOnly = true;
  config.portalTimeoutAction = PORTAL_REOPEN_LOOP;

  wifiManager.onConfigModeStart([](String ip) {
    Serial.print("Portal Started: http://");
    Serial.println(ip);
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("Portal Closed");
  });

  wifiManager.onConfigModeTimeout([]() {
    Serial.println("Portal Timeout");
  });

  wifiManager.begin(config);
}

void loop() {
  wifiManager.loop();
}
