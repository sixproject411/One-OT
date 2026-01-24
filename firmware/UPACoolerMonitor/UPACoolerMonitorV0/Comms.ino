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
    } else if (ch != '\r') {
      serialInputBuffer += ch;
    }
  }
}

void printMemStatus(const char *tag) {
  UBaseType_t watermark = uxTaskGetStackHighWaterMark(NULL);
  uint32_t freeHeap = esp_get_free_heap_size();
  uint32_t largestBlock = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);

  Serial.print(tag);
  Serial.print(F(" core "));
  Serial.print(xPortGetCoreID());
  Serial.print(F(" | stack words "));
  Serial.print(watermark);
  Serial.print(F(" | heap "));
  Serial.print(freeHeap);
  Serial.print(F(" | largest "));
  Serial.println(largestBlock);
}

void printStatus() {
  bool firebaseReady = firebaseInitialized && app.ready();

  Serial.println(F("STATUS:"));
  Serial.print(F("  WIFI      : "));
  Serial.println(wifiConnected ? F("CONNECTED") : F("DISCONNECTED"));
  Serial.print(F("  INTERNET  : "));
  Serial.println(internetConnected ? F("CONNECTED") : F("DISCONNECTED"));
  Serial.print(F("  FIREBASE  : "));
  Serial.println(firebaseReady ? F("READY") : F("NOT_READY"));
}
