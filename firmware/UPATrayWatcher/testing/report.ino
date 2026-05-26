void printHeader() {
  Serial.println();
  Serial.println(F("╔═══════════════════════════════════════════╗"));
  Serial.println(F("║     UPA Insight - WiFi Stress Test       ║"));
  Serial.println(F("╚═══════════════════════════════════════════╝"));
  Serial.println();
}

void printSection(const char* title) {
  Serial.println();
  Serial.printf("[%s]\n", title);
  for (int i = 0; i < 50; i++) Serial.print("─");
  Serial.println();
}

void printVerdict() {
  Serial.println();
  Serial.println(F("╔═══════════════════════════════════════════╗"));
  Serial.println(F("║              TEST VERDICT                 ║"));
  Serial.println(F("╚═══════════════════════════════════════════╝"));

  Serial.println();

  if (wifiConnected) {
    Serial.printf("  ✅ WiFi:         Connected  (%d ms)\n", wifiConnectDurationMs);
  } else {
    Serial.println("  ❌ WiFi:         FAILED");
  }

  if (internetReachable) {
    Serial.println("  ✅ Internet:     Available");
  } else if (wifiConnected) {
    Serial.println("  ❌ Internet:     Not reachable");
  } else {
    Serial.println("  ⚪ Internet:     Not tested");
  }

  if (wifiConnected) {
    Serial.printf("  📡 Signal:       %d dBm (%s)\n", wifiRSSI, rssiLabel(wifiRSSI));
  }

  if (httpSampleCount > 0) {
    float sum = 0, minVal = 99999, maxVal = 0;
    for (int i = 0; i < httpSampleCount; i++) {
      sum += httpLatencies[i];
      if (httpLatencies[i] < minVal) minVal = httpLatencies[i];
      if (httpLatencies[i] > maxVal) maxVal = httpLatencies[i];
    }
    float avg = sum / httpSampleCount;

    const char* verdict;
    if (avg < 50) verdict = "Excellent";
    else if (avg < 100) verdict = "Good";
    else if (avg < 200) verdict = "Fair";
    else verdict = "Poor";

    Serial.printf("  ⚡ Latency:       %.0fms avg (%s)\n", avg, verdict);
  }

  if (scanResultCount > 0) {
    Serial.printf("  📶 Networks:     %d found\n", scanResultCount);
  }

  Serial.println();
  Serial.println(F("═════════════════════════════════════════════"));
  Serial.println();

  if (firebaseReachable) {
    Serial.println(F("  Node can connect to Firebase: YES"));
    Serial.println(F("  Tray Watcher system is operational."));
  } else if (wifiConnected) {
    Serial.println(F("  Node can connect to WiFi but NOT Firebase."));
    Serial.println(F("  Check Firebase credentials or network."));
  } else {
    Serial.println(F("  Node cannot connect to WiFi."));
    Serial.println(F("  Check SSID/password or router."));
  }

  Serial.println();
  Serial.println(F("───────────────────────────────────────────"));
}
