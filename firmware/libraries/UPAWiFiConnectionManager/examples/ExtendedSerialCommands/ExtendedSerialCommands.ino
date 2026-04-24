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

void printStored() {
  if (wifiManager.hasStoredCredentials()) {
    Serial.print("Stored SSID: ");
    Serial.println(wifiManager.loadStoredSSID());
    Serial.print("Stored PASS: ");
    Serial.println(wifiManager.loadStoredPassword());
  } else {
    Serial.println("No stored credentials");
  }
}

void setup() {
  Serial.begin(115200);

  wifiManager.enableStorage("upa");
  wifiManager.setRestartOnSave(false);

  UPAWiFiConnectionManager::Config config;
  config.apName = "Extended-Setup";
  config.apPassword = "extended1";
  config.enableConfigPortal = true;
  config.startPortalOnDemandOnly = true;
  config.portalTimeoutAction = PORTAL_RETRY_ONLY;

  wifiManager.onCredentialsSaved([](const String& ssid, const String& pass) {
    Serial.print("Saved SSID: ");
    Serial.println(ssid);
    Serial.print("Saved PASS: ");
    Serial.println(pass);
  });

  wifiManager.begin(config);
  Serial.println("Commands: status, portal, stop, retry, reset, ip, ssid, rssi, prov-on, prov-off, prov-restart, clear-prov, stored, portal-active");
}

void loop() {
  wifiManager.loop();

  if (Serial.available()) {
    String input = Serial.readStringUntil('\n');
    input.trim();

    if (input == "status") {
      printStatus();
    } else if (input == "portal") {
      Serial.println("CMD: Request Portal");
      wifiManager.requestConfigPortalStart();
    } else if (input == "stop") {
      Serial.println("CMD: Stop Portal");
      wifiManager.stopConfigPortal();
    } else if (input == "retry") {
      Serial.println("CMD: Retry WiFi");
      wifiManager.retryConnection();
    } else if (input == "reset") {
      Serial.println("CMD: Reset Settings");
      wifiManager.resetSettings();
    } else if (input == "ip") {
      Serial.print("IP: ");
      Serial.println(wifiManager.getDeviceIP());
    } else if (input == "ssid") {
      Serial.print("SSID: ");
      Serial.println(wifiManager.getSSID());
    } else if (input == "rssi") {
      Serial.print("RSSI: ");
      Serial.println(wifiManager.getRSSI());
    } else if (input == "prov-on") {
      wifiManager.setProvisioningMode(true);
      Serial.println("Provisioning mode enabled");
    } else if (input == "prov-off") {
      wifiManager.setProvisioningMode(false);
      Serial.println("Provisioning mode disabled");
    } else if (input == "prov-restart") {
      Serial.println("Provisioning restart");
      wifiManager.requestProvisioningRestart();
    } else if (input == "clear-prov") {
      wifiManager.clearProvisioningFlag();
      Serial.println("Provisioning flag cleared");
    } else if (input == "stored") {
      printStored();
    } else if (input == "portal-active") {
      Serial.println(wifiManager.isConfigPortalActive() ? "Active" : "Inactive");
    }
  }
}
