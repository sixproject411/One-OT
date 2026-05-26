void runWifiConnect() {
  printSection("WiFi Connection");

  Serial.printf("  SSID: %s\n", WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);

  wifiConnectStartMs = millis();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  bool connected = false;
  while (millis() - wifiConnectStartMs < WIFI_CONNECT_TIMEOUT_MS) {
    if (WiFi.status() == WL_CONNECTED) {
      connected = true;
      break;
    }
    delay(200);
    attempts++;
    if (attempts % 5 == 0) Serial.print(".");
  }

  wifiConnectDurationMs = millis() - wifiConnectStartMs;

  if (connected) {
    wifiConnected = true;
    wifiIP = WiFi.localIP().toString();
    wifiRSSI = WiFi.RSSI();
    wifiChannel = WiFi.channel();

    Serial.println();
    Serial.printf("  Status: CONNECTED  (%dms)\n", wifiConnectDurationMs);
    Serial.printf("  IP: %s\n", wifiIP.c_str());
    Serial.printf("  RSSI: %d dBm  (%s)\n", wifiRSSI, rssiLabel(wifiRSSI));
    Serial.printf("  Channel: %d\n", wifiChannel);
    Serial.printf("  Gateway: %s\n", WiFi.gatewayIP().toString().c_str());
    Serial.printf("  DNS: %s\n", WiFi.dnsIP().toString().c_str());
  } else {
    wifiConnected = false;
    Serial.println();
    Serial.printf("  Status: FAILED  (%dms)\n", wifiConnectDurationMs);
    Serial.printf("  Reason: %s\n", wifiStatusString(WiFi.status()));
  }
}

void runWifiScan() {
  printSection("WiFi Scan (nearby networks)");

  int16_t num = WiFi.scanNetworks(false, false, false, 300U, 0);
  scanResultCount = num;

  if (num == WIFI_SCAN_FAILED) {
    Serial.println("  Scan failed");
    return;
  }

  if (num == 0) {
    Serial.println("  No networks found");
    return;
  }

  Serial.printf("  Found %d networks\n", num);
  Serial.println();

  for (int16_t i = 0; i < num && i < 15; i++) {
    String ssid = WiFi.SSID(i);
    if (ssid.length() == 0) ssid = "(hidden)";

    int rssi = WiFi.RSSI(i);
    int bars = map(constrain(rssi, -95, -30), -95, -30, 1, 8);
    bars = constrain(bars, 1, 8);

    String encrypted = WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? "  " : "🔒";

    Serial.printf("  CH %2d  %-22s  %4d dBm  %s\n",
                  WiFi.channel(i), ssid.c_str(), rssi, encrypted.c_str());

    Serial.print("       ");
    for (int b = 0; b < bars; b++) Serial.print("█");
    for (int b = bars; b < 8; b++) Serial.print("░");
    Serial.println();
  }

  WiFi.scanDelete();
}

const char* wifiStatusString(wl_status_t status) {
  switch (status) {
    case WL_NO_SSID_AVAIL: return "SSID not found";
    case WL_CONNECT_FAILED: return "Connection failed";
    case WL_CONNECTION_LOST: return "Connection lost";
    case WL_DISCONNECTED: return "Disconnected";
    default: return "Unknown";
  }
}

const char* rssiLabel(int rssi) {
  if (rssi >= -50) return "Excellent";
  if (rssi >= -60) return "Good";
  if (rssi >= -70) return "Fair";
  return "Poor";
}
