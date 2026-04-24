#include <UPAWiFiConnectionManager.h>

#define LED_WIFI 2
#define LED_INTERNET 4

UPAWiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);
  
  pinMode(LED_WIFI, OUTPUT);
  pinMode(LED_INTERNET, OUTPUT);
  digitalWrite(LED_WIFI, LOW);
  digitalWrite(LED_INTERNET, LOW);

  UPAWiFiConnectionManager::Config config;
  config.apName = "SmartDevice-Config";
  config.apPassword = "setuppass";
  config.internetCheckUrl = "http://connectivitycheck.gstatic.com/generate_204";
  config.internetCheckIntervalMs = 10000;
  config.configPortalTimeoutSec = 300;
  config.connectTimeoutSec = 30;
  config.connectRetries = 3;
  config.maxOfflineMsBeforeReset = 600000;
  config.maxDisconnectMsBeforePortal = 120000;
  config.enableConfigPortal = false;
  config.infiniteRetry = false;
  config.retryIntervalMs = 3000;
  config.maxRetryIntervalMs = 60000;
  config.portalStartTimeoutMs = 10000;
  config.enableWatchdog = false;
  config.portalTimeoutAction = PORTAL_CLOSE_AND_RETRY;
  config.disconnectTimeoutAction = DISCONNECT_OPEN_PORTAL;
  config.offlineTimeoutAction = OFFLINE_RESET;

  wifiManager.onWiFiConnect([]() {
    Serial.println("[CB] WiFi Connected");
    Serial.print("[CB] SSID: ");
    Serial.println(wifiManager.getSSID());
    Serial.print("[CB] RSSI: ");
    Serial.print(wifiManager.getRSSI());
    Serial.println(" dBm");
    digitalWrite(LED_WIFI, HIGH);
  });

  wifiManager.onWiFiDisconnect([]() {
    Serial.println("[CB] WiFi Disconnected");
    Serial.print("[CB] Reason: ");
    Serial.println(wifiManager.getDisconnectReason());
    digitalWrite(LED_WIFI, LOW);
    digitalWrite(LED_INTERNET, LOW);
  });

  wifiManager.onInternetAvailable([]() {
    Serial.println("[CB] Internet Available");
    digitalWrite(LED_INTERNET, HIGH);
  });

  wifiManager.onInternetLost([]() {
    Serial.println("[CB] Internet Lost");
    digitalWrite(LED_INTERNET, LOW);
  });

  wifiManager.onConfigModeStart([](String ip) {
    Serial.println("[CB] Config Portal Started");
    Serial.print("[CB] AP IP: ");
    Serial.println(ip);
    for (int i = 0; i < 5; i++) {
      digitalWrite(LED_WIFI, HIGH);
      delay(100);
      digitalWrite(LED_WIFI, LOW);
      delay(100);
    }
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("[CB] Config Portal Ended");
  });

  wifiManager.onConfigModeStartFailed([]() {
    Serial.println("[CB] Config Portal Failed to Start");
  });

  wifiManager.onConfigModeTimeout([]() {
    Serial.println("[CB] Config Portal Timeout");
  });

  wifiManager.begin(config);
  Serial.println("System initialized with custom behaviors");
}

void loop() {
  wifiManager.loop();

  static unsigned long lastStatus = 0;
  if (millis() - lastStatus > 5000) {
    lastStatus = millis();
    
    Serial.println("--- Status ---");
    Serial.printf("WiFi: %s\n", wifiManager.isWiFiConnected() ? "Connected" : "Disconnected");
    Serial.printf("Internet: %s\n", wifiManager.isInternetConnected() ? "Available" : "Unavailable");
    Serial.printf("Portal: %s\n", wifiManager.isConfigPortalActive() ? "Active" : "Inactive");
    
    if (wifiManager.isWiFiConnected()) {
      Serial.printf("IP: %s\n", wifiManager.getDeviceIP().c_str());
      Serial.printf("RSSI: %d dBm\n", wifiManager.getRSSI());
    }
    Serial.println("--------------");
  }
}
