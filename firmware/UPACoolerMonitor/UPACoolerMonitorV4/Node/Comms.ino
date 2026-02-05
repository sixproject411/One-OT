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
      if (command == "DEBUG_ON" || command == "DEBUG_SERIAL_ON") {
        debugSerial = true;
      }
      if (command == "DEBUG_OFF" || command == "DEBUG_SERIAL_OFF") {
        debugSerial = false;
      }
      if (command == "DEBUG_MESH_ON") {
        debugMeshTx = true;
        debugMeshRx = true;
      }
      if (command == "DEBUG_MESH_OFF") {
        debugMeshTx = false;
        debugMeshRx = false;
      }
      if (command == "DEBUG_MESH_RX_ON") {
        debugMeshRx = true;
      }
      if (command == "DEBUG_MESH_RX_OFF") {
        debugMeshRx = false;
      }
      if (command == "DEBUG_MESH_TX_ON") {
        debugMeshTx = true;
      }
      if (command == "DEBUG_MESH_TX_OFF") {
        debugMeshTx = false;
      }
      if (command == "DEBUG_STATUS") {
        printDebugStatus();
      }
      if (command == "PULSE") {
        startRelayPulse();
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
  Serial.println(F("  DEBUG_SERIAL_ON  : enable serial status logging"));
  Serial.println(F("  DEBUG_SERIAL_OFF : disable serial status logging"));
  Serial.println(F("  DEBUG_MESH_ON    : enable mesh rx/tx logging"));
  Serial.println(F("  DEBUG_MESH_OFF   : disable mesh rx/tx logging"));
  Serial.println(F("  DEBUG_MESH_RX_ON : enable mesh rx logging"));
  Serial.println(F("  DEBUG_MESH_RX_OFF: disable mesh rx logging"));
  Serial.println(F("  DEBUG_MESH_TX_ON : enable mesh tx logging"));
  Serial.println(F("  DEBUG_MESH_TX_OFF: disable mesh tx logging"));
  Serial.println(F("  DEBUG_STATUS     : show debug flags"));
  Serial.println(F("  DEBUG_ON         : alias for DEBUG_SERIAL_ON"));
  Serial.println(F("  DEBUG_OFF        : alias for DEBUG_SERIAL_OFF"));
  Serial.println(F("  PULSE    : trigger relay pulse"));
  Serial.println(F("  HELP     : show this list"));
}

void printDebugStatus() {
  Serial.println(F("DEBUG:"));
  Serial.print(F("  SERIAL: "));
  Serial.println(debugSerial ? F("ON") : F("OFF"));
  Serial.print(F("  MESH_RX: "));
  Serial.println(debugMeshRx ? F("ON") : F("OFF"));
  Serial.print(F("  MESH_TX: "));
  Serial.println(debugMeshTx ? F("ON") : F("OFF"));
}
