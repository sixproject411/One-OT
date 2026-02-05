#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

unsigned long lastStatus = 0;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "WatchdogDemo";
  config.apPassword = "watchdog";
  config.enableWatchdog = true;
  config.internetCheckIntervalMs = 5000;
  config.enableConfigPortal = false;

  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onWiFiDisconnect([]() {
    Serial.println("EVENT: WiFi Disconnected");
  });

  wifiManager.begin(config);
}

void loop() {
  wifiManager.loop();

  if (millis() - lastStatus > 3000) {
    lastStatus = millis();
    Serial.print("WiFi: ");
    Serial.println(wifiManager.isWiFiConnected() ? "Connected" : "Disconnected");
  }
}
