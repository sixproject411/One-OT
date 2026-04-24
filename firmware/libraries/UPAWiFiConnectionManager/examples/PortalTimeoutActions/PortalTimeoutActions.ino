#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;
const uint8_t portalMode = 0;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "PortalActions";
  config.apPassword = "action123";
  config.enableConfigPortal = true;
  config.autoStartPortalOnBegin = false;
  config.startPortalOnDemandOnly = true;
  config.configPortalTimeoutSec = 60;

  if (portalMode == 0) {
    config.portalTimeoutAction = PORTAL_CLOSE_AND_RETRY;
  } else if (portalMode == 1) {
    config.portalTimeoutAction = PORTAL_REOPEN_LOOP;
  } else {
    config.portalTimeoutAction = PORTAL_RESET;
  }

  wifiManager.onConfigModeStart([](String ip) {
    Serial.print("Portal IP: ");
    Serial.println(ip);
  });

  wifiManager.onConfigModeTimeout([]() {
    Serial.println("Portal Timeout");
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("Portal Ended");
  });

  wifiManager.begin(config);
  Serial.print("Portal mode: ");
  Serial.println(portalMode);
  Serial.println("Command: portal");
}

void loop() {
  wifiManager.loop();

  if (Serial.available()) {
    String input = Serial.readStringUntil('\n');
    input.trim();
    if (input == "portal") {
      wifiManager.requestConfigPortalStart();
    }
  }
}
