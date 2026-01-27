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
      if (command == "DEBUG_ON") {
        isStatusDebugEnabled = true;
      }
      if (command == "DEBUG_OFF") {
        isStatusDebugEnabled = false;
      }
      if (command == "PULSE") {
        startRelayPulse();
      }
      if (command == "PORTAL") {
        wifiManager.startConfigPortal();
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
  Serial.print(F("  RELAY                 : "));
  Serial.println(isRelayOn ? F("ON") : F("OFF"));
  Serial.print(F("  FEEDBACK STATE        : "));
  if (feedbackState == FEEDBACK_ON) {
    Serial.println(F("ON"));
  } else if (feedbackState == FEEDBACK_OFF) {
    Serial.println(F("OFF"));
  } else {
    Serial.println(F("ERROR"));
  }
  Serial.print(F("  FEEDBACK RAW          : "));
  Serial.println(rawFeedbackState ? 1 : 0);
  Serial.print(F("  FEEDBACK DEBOUNCED    : "));
  Serial.println(debouncedFeedbackState ? 1 : 0);
  Serial.print(F("  BLINK TOGGLES         : "));
  Serial.println(blinkToggleCount);
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  STATUS   : show relay and feedback status"));
  Serial.println(F("  MEMSIZE  : show stack/heap status for Loop task"));
  Serial.println(F("  DEBUG_ON : enable status logging"));
  Serial.println(F("  DEBUG_OFF: disable status logging"));
  Serial.println(F("  PULSE    : trigger relay pulse"));
  Serial.println(F("  PORTAL   : start wifi portal"));
  Serial.println(F("  HELP     : show this list"));
}
