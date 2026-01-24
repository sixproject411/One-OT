void handleSerialInput() {
  while (Serial.available() > 0) {
    char ch = (char)Serial.read();
    if (ch == '\n') {
      String command = serialInputBuffer;
      command.trim();
      serialInputBuffer = "";
      if (command.length() == 0) {
        continue;
      }
      if (command == "MEMSIZE") {
        shouldReportMem = true;
        memReportLoopPrinted = false;
      }
      if (command == "STATUS") {
        printStatus();
      }
      if (command == "HELP") {
        printHelp();
      }
    } else if (ch != '\r') {
      serialInputBuffer += ch;
    }
  }
}

void printMemStatus(const char *tag) {
  UBaseType_t watermark = uxTaskGetStackHighWaterMark(NULL);
  size_t stackBytes = watermark * sizeof(StackType_t);
  uint32_t freeHeap = esp_get_free_heap_size();
  uint32_t largestBlock = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);

  Serial.print(F("MEMORY STATUS ("));
  Serial.print(tag);
  Serial.println(F("):"));
  Serial.print(F("  CORE                  : "));
  Serial.println(xPortGetCoreID());
  Serial.print(F("  STACK FREE            : "));
  Serial.print(watermark);
  Serial.print(F(" words ("));
  Serial.print(stackBytes);
  Serial.println(F(" bytes)"));
  Serial.print(F("  HEAP FREE             : "));
  Serial.print(freeHeap);
  Serial.println(F(" bytes"));
  Serial.print(F("  HEAP LARGEST BLOCK    : "));
  Serial.print(largestBlock);
  Serial.println(F(" bytes"));
}

void printStatus() {
  bool firebaseReady = firebaseInitialized && app.ready();
  unsigned long now = millis();
  unsigned long ageMs = lastInternetCheckMs == 0 ? 0 : now - lastInternetCheckMs;

  Serial.println(F("STATUS:"));
  Serial.print(F("  WIFI                  : "));
  Serial.println(wifiConnected ? F("CONNECTED") : F("DISCONNECTED"));
  Serial.print(F("  INTERNET              : "));
  Serial.println(internetConnected ? F("CONNECTED") : F("DISCONNECTED"));
  Serial.print(F("  INTERNET RTT          : "));
  if (lastInternetCheckMs == 0) {
    Serial.println(F("N/A"));
  } else {
    Serial.print(lastInternetLatencyMs);
    Serial.println(F(" ms"));
  }
  Serial.print(F("  INTERNET LAST CHECK   : "));
  if (lastInternetCheckMs == 0) {
    Serial.println(F("N/A"));
  } else {
    Serial.print(ageMs / 1000);
    Serial.println(F(" s ago"));
  }
  Serial.print(F("  INTERNET CHECK OK     : "));
  Serial.println(lastInternetCheckOk ? F("YES") : F("NO"));
  Serial.print(F("  FIREBASE              : "));
  Serial.println(firebaseReady ? F("READY") : F("NOT_READY"));
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  STATUS   : show WiFi/Internet/Firebase status"));
  Serial.println(F("  MEMSIZE  : show stack/heap status for Loop and WiFi task"));
  Serial.println(F("  HELP     : show this list"));
}
