void serviceSerialCli() {
  if (!Serial.available()) return;
  String command = Serial.readStringUntil('\n');
  command.trim();
  String commandUpper = command;
  commandUpper.toUpperCase();

  if (commandUpper == "SHOW") {
    JsonDocument doc;
    buildReadingJson(doc);
    serializeJsonPretty(doc, Serial);
    Serial.println();
  } else if (commandUpper == "SLAVES") {
    for (uint8_t i = 0; i < MAX_MODBUS_SLAVES; i++) {
      const SlaveSlot &s = slaveSlots[i];
      Serial.printf("Slot %u: %s id=%u primary=%d discovered=%d quality=%s V=%.1f A=%.1f kW=%.2f kWh=%.1f\n",
                    static_cast<unsigned int>(i), s.deviceId, static_cast<unsigned int>(s.slaveId),
                    s.isPrimary ? 1 : 0, s.discovered ? 1 : 0, s.reading.quality.c_str(),
                    s.reading.voltage, s.reading.current, s.reading.power, s.reading.energy);
    }
  } else if (commandUpper == "POLL") {
    pollRequested = true;
    Serial.println("Poll queued");
  } else if (commandUpper == "REBOOT") {
    diagnosticsNoteRestart("serial REBOOT");
    Serial.println("Rebooting");
    delay(50);
    ESP.restart();
  } else if (commandUpper == "DIAG" || commandUpper == "CHECKPOINT") {
    diagnosticsPrint();
  } else if (commandUpper == "HEAP") {
    diagnosticsPrintHeap();
  } else if (commandUpper == "RESET") {
    Serial.printf("[DIAG][RESET] esp=%d\n", static_cast<int>(esp_reset_reason()));
  } else if (commandUpper == "PORTAL") {
    powerPrefs.begin(CONFIG_NAMESPACE, false);
    powerPrefs.putBool("portal", true);
    powerPrefs.end();
    Serial.println("Config portal requested; rebooting");
    scheduleRestart(0);
  } else if (commandUpper == "SHOW CONFIG") {
    Serial.printf("Config: ssid=%s deviceId=%s portal=%s\n", stationSsid.c_str(), DEVICE_ID, portalMode ? "active" : "inactive");
  } else if (commandUpper.startsWith("SET CONFIG ")) {
    String rest = command.substring(11);
    const int separator = rest.indexOf(' ');
    if (separator <= 0) {
      Serial.println("Usage: SET CONFIG <ssid|password> <value>");
      return;
    }
    String key = rest.substring(0, separator);
    key.toUpperCase();
    const String value = rest.substring(separator + 1);
    String ssid = stationSsid;
    String password = stationPassword;
    if (key == "SSID") ssid = value;
    else if (key == "PASSWORD") password = value;
    else {
      Serial.println("Unknown config key");
      return;
    }
    savePowerConfig(ssid, password);
    Serial.println("WiFi config saved; rebooting");
    scheduleRestart(0);
  } else {
    Serial.println("Commands: SHOW, POLL, DIAG, HEAP, RESET, CHECKPOINT, SHOW CONFIG, SET CONFIG <ssid|password> <value>, PORTAL, REBOOT");
  }
}
