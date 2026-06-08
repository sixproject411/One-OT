static void loadMeshPrefs() {
  meshPrefix = meshPrefs.getString("prefix", DEFAULT_MESH_PREFIX);
  meshPassword = meshPrefs.getString("pass", DEFAULT_MESH_PASSWORD);
  meshPort = static_cast<uint16_t>(meshPrefs.getUInt("port", DEFAULT_MESH_PORT));
  meshChannel = meshPrefs.getUChar("chan", DEFAULT_MESH_CHANNEL);
  stationSsid = meshPrefs.getString("staSsid", DEFAULT_STATION_SSID);
  stationPassword = meshPrefs.getString("staPass", DEFAULT_STATION_PASSWORD);
}

void initMeshPrefs() {
  meshPrefs.begin("mesh-cfg", false);
  if (!meshPrefs.isKey("prefix")) {
    meshPrefs.putString("prefix", DEFAULT_MESH_PREFIX);
  }
  if (!meshPrefs.isKey("pass")) {
    meshPrefs.putString("pass", DEFAULT_MESH_PASSWORD);
  }
  if (!meshPrefs.isKey("port")) {
    meshPrefs.putUInt("port", DEFAULT_MESH_PORT);
  }
  if (!meshPrefs.isKey("chan")) {
    meshPrefs.putUChar("chan", DEFAULT_MESH_CHANNEL);
  }
  if (!meshPrefs.isKey("staSsid")) {
    meshPrefs.putString("staSsid", DEFAULT_STATION_SSID);
  }
  if (!meshPrefs.isKey("staPass")) {
    meshPrefs.putString("staPass", DEFAULT_STATION_PASSWORD);
  }
  loadMeshPrefs();
  meshPrefs.end();
}

static void showConfig() {
  Serial.printf("[CFG] prefix=%s\n", meshPrefix.c_str());
  Serial.printf("[CFG] pass=%s\n", meshPassword.c_str());
  Serial.printf("[CFG] port=%u\n", meshPort);
  Serial.printf("[CFG] chan=%u\n", meshChannel);
  Serial.printf("[CFG] staSsid=%s\n", stationSsid.c_str());
  Serial.printf("[CFG] staPass=%s\n", stationPassword.c_str());
}

void showAllConfig() {
  Serial.println("========== V5 Bridge Config ==========");
  Serial.println("[mesh-cfg]");
  Serial.printf("  prefix  : %s\n", meshPrefix.c_str());
  Serial.printf("  pass    : %s\n", meshPassword.c_str());
  Serial.printf("  port    : %u\n", meshPort);
  Serial.printf("  chan    : %u\n", meshChannel);
  Serial.printf("  staSsid : %s\n", stationSsid.c_str());
  Serial.printf("  staPass : %s\n", stationPassword.c_str());
  Serial.println("======================================");
}

static bool setConfigValue(const String &key, const String &value) {
  meshPrefs.begin("mesh-cfg", false);
  bool updated = true;
  if (key == "prefix") {
    meshPrefs.putString("prefix", value);
  } else if (key == "pass") {
    meshPrefs.putString("pass", value);
  } else if (key == "port") {
    meshPrefs.putUInt("port", static_cast<uint32_t>(value.toInt()));
  } else if (key == "chan") {
    meshPrefs.putUChar("chan", static_cast<uint8_t>(value.toInt()));
  } else if (key == "staSsid") {
    meshPrefs.putString("staSsid", value);
  } else if (key == "staPass") {
    meshPrefs.putString("staPass", value);
  } else {
    updated = false;
  }
  if (updated) {
    loadMeshPrefs();
  }
  meshPrefs.end();
  return updated;
}

static void resetConfig() {
  meshPrefs.begin("mesh-cfg", false);
  meshPrefs.clear();
  meshPrefs.end();
  Serial.println("[CFG] mesh-cfg cleared, rebooting...");
  delay(100);
  ESP.restart();
}

static void processSerialCommand(const String &command) {
  if (command == "HELP") {
    Serial.println(F("Available commands:"));
    Serial.println(F("  SHOW CONFIG              - lihat credential saat ini"));
    Serial.println(F("  SET CONFIG <key> <value>  - ubah satu nilai NVS (reboot to apply)"));
    Serial.println(F("  RESET CONFIG              - hapus NVS mesh-cfg + reboot from Config.h"));
    Serial.println(F("  REBOOT                    - restart ESP32 tanpa ubah config"));
    Serial.println(F("  HELP                      - tampilkan ini"));
    Serial.println(F("  PORTAL                    - masuk mode config AP (reboot)"));
    Serial.println(F("Keys: prefix, pass, port, chan, staSsid, staPass"));
    return;
  }

  if (command == "SHOW CONFIG") {
    showConfig();
    return;
  }

  if (command == "REBOOT") {
    Serial.println(F("[CFG] rebooting..."));
    delay(100);
    ESP.restart();
    return;
  }

  if (command == "RESET CONFIG") {
    resetConfig();
    return;
  }

  if (command == "PORTAL") {
    Serial.println(F("[CFG] entering config AP mode..."));
    setPortalRequestFlag(true);
    delay(100);
    ESP.restart();
    return;
  }

  if (!command.startsWith("SET CONFIG ")) {
    return;
  }

  String rest = command.substring(11);
  int spaceIndex = rest.indexOf(' ');
  if (spaceIndex <= 0) {
    Serial.println("[CFG] usage: SET CONFIG <key> <value>");
    return;
  }

  String key = rest.substring(0, spaceIndex);
  String value = rest.substring(spaceIndex + 1);
  value.trim();
  if (value.length() == 0) {
    Serial.println("[CFG] value required");
    return;
  }

  if (!setConfigValue(key, value)) {
    Serial.println("[CFG] unknown key");
    return;
  }

  Serial.printf("[CFG] saved %s=%s, reboot to apply\n", key.c_str(), value.c_str());
}

void handleSerialInput() {
  while (Serial.available() > 0) {
    char input = static_cast<char>(Serial.read());
    if (input == '\n') {
      String command = serialInputBuffer;
      serialInputBuffer = "";
      command.trim();
      if (command.length() > 0) {
        processSerialCommand(command);
      }
    } else if (input != '\r') {
      serialInputBuffer += input;
    }
  }
}
