#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "InternetCheck";
  config.apPassword = "checknet";
  config.internetCheckUrl = "http://clients3.google.com/generate_204";
  config.internetCheckIntervalMs = 15000;
  config.connectTimeoutSec = 15;
  config.connectRetries = 3;
  config.enableConfigPortal = false;
  config.infiniteRetry = true;

  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onInternetAvailable([]() {
    Serial.println("EVENT: Internet Available");
  });

  wifiManager.onInternetLost([]() {
    Serial.println("EVENT: Internet Lost");
  });

  wifiManager.begin(config);
}

void loop() {
  wifiManager.loop();
}
