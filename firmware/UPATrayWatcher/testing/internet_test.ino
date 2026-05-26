void runDnsTest() {
  printSection("DNS Resolution");

  if (!wifiConnected) {
    Serial.println("  SKIP (WiFi not connected)");
    return;
  }

  resolveDns(TARGET_DNS_1);
  resolveDns(TARGET_DNS_2);
}

void resolveDns(const char* host) {
  IPAddress ip;
  unsigned long start = millis();
  bool ok = WiFi.hostByName(host, ip);
  unsigned long elapsed = millis() - start;

  if (ok) {
    Serial.printf("  %-40s  → %s  (%dms)\n", host, ip.toString().c_str(), elapsed);
  } else {
    Serial.printf("  %-40s  → FAILED  (%dms)\n", host, elapsed);
  }
}

void runInternetCheck() {
  printSection("Internet Reachability");

  if (!wifiConnected) {
    Serial.println("  SKIP (WiFi not connected)");
    return;
  }

  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);

  unsigned long start = millis();
  http.begin(TARGET_HTTP);
  int code = http.GET();
  unsigned long elapsed = millis() - start;
  String err = http.errorToString(code);
  http.end();

  internetReachable = (code == HTTP_CODE_NO_CONTENT || code == HTTP_CODE_OK);

  if (internetReachable) {
    Serial.printf("  %-40s  → %d  (RTT: %dms)\n", "clients3.google.com/generate_204", code, elapsed);
  } else {
    Serial.printf("  %-40s  → FAILED  (%s, %dms)\n", "clients3.google.com/generate_204", err.c_str(), elapsed);
  }

  start = millis();
  http.begin(TARGET_FIREBASE);
  code = http.GET();
  elapsed = millis() - start;
  err = http.errorToString(code);
  http.end();

  firebaseReachable = (code == HTTP_CODE_OK);
  if (firebaseReachable) {
    Serial.printf("  %-40s  → %d  (RTT: %dms)\n", "Firebase RTDB", code, elapsed);
  } else {
    Serial.printf("  %-40s  → FAILED  (%s, %dms)\n", "Firebase RTDB", err.c_str(), elapsed);
  }
}

void runLatencyTest() {
  printSection("Latency & Speed Test");

  if (!wifiConnected || !internetReachable) {
    Serial.println("  SKIP (no internet)");
    return;
  }

  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);

  httpSampleCount = 0;
  int lossCount = 0;

  Serial.println("  HTTP RTT (5 samples to clients3.google.com):");

  for (int i = 0; i < LATENCY_SAMPLE_COUNT; i++) {
    unsigned long start = micros();
    http.begin(TARGET_HTTP);
    int code = http.GET();
    unsigned long elapsed = micros() - start;
    http.end();

    if (code == HTTP_CODE_NO_CONTENT || code == HTTP_CODE_OK) {
      float ms = elapsed / 1000.0f;
      httpLatencies[httpSampleCount++] = ms;
      Serial.printf("    %d: %.0fms\n", i + 1, ms);
    } else {
      lossCount++;
      Serial.printf("    %d: TIMEOUT\n", i + 1);
    }

    if (i < LATENCY_SAMPLE_COUNT - 1) delay(200);
  }

  if (httpSampleCount > 0) {
    float sum = 0, minVal = 99999, maxVal = 0;
    for (int i = 0; i < httpSampleCount; i++) {
      sum += httpLatencies[i];
      if (httpLatencies[i] < minVal) minVal = httpLatencies[i];
      if (httpLatencies[i] > maxVal) maxVal = httpLatencies[i];
    }
    float avg = sum / httpSampleCount;
    int total = httpSampleCount + lossCount;
    int lossPct = (lossCount * 100) / total;

    Serial.println();
    Serial.printf("  Samples: %d/%d  |  Loss: %d%%\n", httpSampleCount, total, lossPct);
    Serial.printf("  Min: %.0fms  |  Max: %.0fms  |  Avg: %.0fms\n", minVal, maxVal, avg);
  }
}
