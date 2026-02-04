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
      if (command == "PORTAL") {
        portalRequested = true;
      }
      if (command == "CLEAR_PROV") {
        wifiManager.clearProvisioningFlag();
        Serial.println("Provisioning flag cleared. Restarting...");
        delay(100);
        ESP.restart();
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

String maskPassword(size_t len) {
  if (len == 0) {
    return "";
  }
  size_t shown = len;
  if (shown > 32) {
    shown = 32;
  }
  String out;
  out.reserve(shown + (len > shown ? 3 : 0));
  for (size_t i = 0; i < shown; ++i) {
    out += '*';
  }
  if (len > shown) {
    out += "...";
  }
  return out;
}

void printStatus() {
  bool wifiConnected = wifiManager.isWiFiConnected();
  bool internetConnected = wifiManager.isInternetConnected();
  bool hasStored = wifiManager.hasStoredCredentials();
  bool provisioningRequested = wifiManager.isProvisioningRequested();
  String storedSsid = wifiManager.loadStoredSSID();
  String storedPass = wifiManager.loadStoredPassword();
  String activeSsid = wifiManager.getSSID();

  Serial.println(F("STATUS:"));
  Serial.print(F("  PROVISIONING MODE     : "));
  Serial.println(isProvisioningMode ? F("YES") : F("NO"));
  Serial.print(F("  PROVISIONING REQUEST  : "));
  Serial.println(provisioningRequested ? F("YES") : F("NO"));
  Serial.print(F("  STORED WIFI           : "));
  Serial.println(hasStored ? F("YES") : F("NO"));
  Serial.print(F("  STORED SSID           : "));
  Serial.println(storedSsid);
  Serial.print(F("  STORED PASS           : "));
  Serial.print(maskPassword(static_cast<size_t>(storedPass.length())));
  Serial.print(F(" (len="));
  Serial.print(storedPass.length());
  Serial.println(F(")"));
  Serial.print(F("  WIFI CONNECTED        : "));
  Serial.println(wifiConnected ? F("YES") : F("NO"));
  Serial.print(F("  WIFI SSID             : "));
  Serial.println(activeSsid);
  Serial.print(F("  WIFI RSSI             : "));
  if (wifiConnected) {
    Serial.println(wifiManager.getRSSI());
  } else {
    Serial.println(F("N/A"));
  }
  Serial.print(F("  INTERNET CONNECTED    : "));
  Serial.println(internetConnected ? F("YES") : F("NO"));
  Serial.print(F("  UPTIME (s)            : "));
  Serial.println(millis() / 1000);

  Serial.print(F("  MESH NODE ID          : "));
  Serial.println(mesh.nodeId());
  Serial.print(F("  MESH CHANNEL          : "));
  Serial.print(mesh.getChannel());
  Serial.print(F(" (default="));
  Serial.print(MESH_CHANNEL);
  Serial.println(F(")"));
  Serial.print(F("  MESH NODES            : "));
  Serial.println(mesh.nodeCount());
  Serial.print(F("  MESH REPEATERS        : "));
  Serial.println(mesh.getRepeaterCount());
  Serial.print(F("  TARGET NODE ID        : "));
  Serial.println(targetNodeId);
  Serial.print(F("  TARGET CONNECTED      : "));
  Serial.println(targetNodeId != 0 && mesh.isConnected(targetNodeId) ? F("YES") : F("NO"));
  Serial.print(F("  LAST LED STATE        : "));
  Serial.println(lastLedState);

  Serial.print(F("  FIREBASE INIT         : "));
  Serial.println(firebaseInitialized ? F("YES") : F("NO"));
  Serial.print(F("  FIREBASE READY        : "));
  Serial.println(app.ready() ? F("YES") : F("NO"));
  Serial.print(F("  FIREBASE QUEUE        : "));
  Serial.println(static_cast<unsigned>(aClient.taskCount()));
  Serial.print(F("  INFO SENT             : "));
  Serial.println(infoSent ? F("YES") : F("NO"));
  Serial.print(F("  TIME READY            : "));
  Serial.println(timeReady ? F("YES") : F("NO"));

  Serial.print(F("  LAST CONTROL STATE    : "));
  Serial.println(lastControlState);
  Serial.print(F("  LAST CONTROL TRIGGER  : "));
  Serial.println(lastControlTriggerMs);
  Serial.print(F("  LAST CONTROL POLL     : "));
  Serial.println(lastControlPollMs);
}

void bootDiagnostic() {
  Serial.println("\n========== BOOT DIAGNOSTIC ==========");
  
  printStatus();
  
  Serial.println("\nWaiting 5 seconds for serial commands...");
  Serial.println("Type CLEAR_PROV to clear provisioning flag");
  
  unsigned long startMs = millis();
  while (millis() - startMs < 5000) {
    if (Serial.available()) {
      String cmd = Serial.readStringUntil('\n');
      cmd.trim();
      if (cmd == "CLEAR_PROV") {
        wifiManager.clearProvisioningFlag();
        Serial.println("Provisioning flag cleared. Restarting...");
        delay(100);
        ESP.restart();
      }
    }
    delay(100);
  }
  
  Serial.println("=====================================\n");
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  STATUS     : show gateway status"));
  Serial.println(F("  MEMSIZE    : show stack/heap status for Loop task"));
  Serial.println(F("  PORTAL     : restart provisioning portal"));
  Serial.println(F("  CLEAR_PROV : clear provisioning flag and restart"));
  Serial.println(F("  HELP       : show this list"));
}
