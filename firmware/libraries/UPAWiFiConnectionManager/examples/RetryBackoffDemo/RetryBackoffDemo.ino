#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

bool lastConnected = false;
unsigned long disconnectedSince = 0;
unsigned long lastStatus = 0;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "RetryBackoff";
  config.apPassword = "retrydemo";
  config.connectTimeoutSec = 10;
  config.connectRetries = 2;
  config.enableConfigPortal = false;
  config.infiniteRetry = false;
  config.enableAutoRetry = true;
  config.retryIntervalMs = 2000;
  config.maxRetryIntervalMs = 60000;
  config.maxDisconnectMsBeforePortal = 30000;
  config.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  config.offlineTimeoutAction = OFFLINE_RETRY_ONLY;
  config.portalTimeoutAction = PORTAL_CLOSE_AND_RETRY;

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

  bool connected = wifiManager.isWiFiConnected();
  if (connected != lastConnected) {
    lastConnected = connected;
    if (!connected) {
      disconnectedSince = millis();
    } else {
      disconnectedSince = 0;
    }
  }

  if (millis() - lastStatus > 4000) {
    lastStatus = millis();
    Serial.print("WiFi: ");
    Serial.println(connected ? "Connected" : "Disconnected");
    if (!connected && disconnectedSince > 0) {
      Serial.print("Disconnected ms: ");
      Serial.println(millis() - disconnectedSince);
    }
  }
}
