#include "WiFiConnectionManager.h"

WiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);

  WiFiConnectionManager::Config config;
  config.apName = "Device-Setup";
  config.apPassword = "";
  config.internetCheckIntervalMs = 5000;
  config.connectTimeoutSec = 20;
  config.connectRetries = 5;
  config.enableConfigPortal = false;
  config.infiniteRetry = true;
  config.retryIntervalMs = 5000;
  config.maxRetryIntervalMs = 30000;
  config.portalStartTimeoutMs = 5000;
  config.maxDisconnectMsBeforePortal = 60000;
  config.portalTimeoutAction = PORTAL_RETRY_ONLY;
  config.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  config.offlineTimeoutAction = OFFLINE_RETRY_ONLY;

  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onWiFiDisconnect([]() {
    Serial.println("EVENT: WiFi Disconnected");
  });

  wifiManager.onInternetAvailable([]() {
    Serial.println("EVENT: Internet Available");
  });

  wifiManager.onInternetLost([]() {
    Serial.println("EVENT: Internet Lost");
  });

  wifiManager.onConfigModeStart([](String ip) {
    Serial.println("EVENT: Config Mode Started at " + ip);
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("EVENT: Config Mode Ended");
  });

  wifiManager.onConfigModeStartFailed([]() {
    Serial.println("EVENT: Config Mode Start Failed");
  });

  wifiManager.begin(config);
  Serial.println("System Ready. Commands: config, stop, reset, retry");
}

void loop() {
  wifiManager.loop();

  if (Serial.available()) {
    String input = Serial.readStringUntil('\n');
    input.trim();

    if (input == "config") {
      Serial.println("CMD: Starting Config Portal...");
      wifiManager.startConfigPortal();
    } else if (input == "stop") {
      Serial.println("CMD: Stopping Config Portal...");
      wifiManager.stopConfigPortal();
    } else if (input == "reset") {
      Serial.println("CMD: Resetting Settings...");
      wifiManager.resetSettings();
    } else if (input == "retry") {
      Serial.println("CMD: Retrying Connection...");
      wifiManager.retryConnection();
    }
  }

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint > 3500) {
    lastPrint = millis();
    Serial.printf("Status: WiFi=%d, Internet=%d, IP=%s\n",
                  wifiManager.isWiFiConnected(),
                  wifiManager.isInternetConnected(),
                  wifiManager.getDeviceIP().c_str());
  }
}
