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
  Serial.println(F("STATUS:"));
  Serial.print(F("  SENSOR                : "));
  Serial.println(sensorPressedState ? F("PRESSED") : F("RELEASED"));
  Serial.print(F("  ALARM LEVEL           : "));
  Serial.println(currentLevel);
  Serial.print(F("  MODE                  : "));
  Serial.println(continuousMode ? F("CONTINUOUS") : F("NORMAL"));
  Serial.print(F("  BEEPING               : "));
  Serial.println(isBeeping ? F("YES") : F("NO"));
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  STATUS   : show sensor and alarm status"));
  Serial.println(F("  MEMSIZE  : show stack/heap status for Loop task"));
  Serial.println(F("  HELP     : show this list"));
}
