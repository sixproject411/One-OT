#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

void printStatus() {
  Serial.print("WiFi: ");
  Serial.println(wifiManager.isWiFiConnected() ? "Connected" : "Disconnected");
  Serial.print("Internet: ");
  Serial.println(wifiManager.isInternetConnected() ? "Available" : "Unavailable");
  Serial.print("Portal: ");
  Serial.println(wifiManager.isConfigPortalActive() ? "Active" : "Inactive");
  Serial.print("IP: ");
  Serial.println(wifiManager.getDeviceIP());
}

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "OnDemand-Setup";
  config.apPassword = "ondemand1";
  config.enableConfigPortal = true;
  config.enableAutoConnect = true;
  config.startPortalOnDemandOnly = true;
  config.portalTimeoutAction = PORTAL_CLOSE_AND_RETRY;

  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onWiFiDisconnect([]() {
    Serial.println("EVENT: WiFi Disconnected");
  });

  wifiManager.onConfigModeStart([](String ip) {
    Serial.print("Portal IP: ");
    Serial.println(ip);
  });

  wifiManager.onConfigModeEnd([]() {
    Serial.println("Portal Ended");
  });

  wifiManager.begin(config);
  Serial.println("Commands: portal, stop, retry, status");
}

void loop() {
  wifiManager.loop();

  if (Serial.available()) {
    String input = Serial.readStringUntil('\n');
    input.trim();

    if (input == "portal") {
      Serial.println("CMD: Request Portal");
      wifiManager.requestConfigPortalStart();
    } else if (input == "stop") {
      Serial.println("CMD: Stop Portal");
      wifiManager.stopConfigPortal();
    } else if (input == "retry") {
      Serial.println("CMD: Retry WiFi");
      wifiManager.retryConnection();
    } else if (input == "status") {
      printStatus();
    }
  }
}
