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
  Serial.printf("CFG: prefix: %s| pass: %s| port: %u| chan: %u| staSsid: %s| staPass: %s\n", meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, stationSsid.c_str(), stationPassword.c_str());
}

void showAllConfig() {
  Serial.printf("BOOTCFG: role: bridge| prefix: %s| pass: %s| port: %u| chan: %u| staSsid: %s| staPass: %s\n", meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, stationSsid.c_str(), stationPassword.c_str());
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
  Serial.println("CFG: namespace: mesh-cfg| action: clear| next: reboot");
  delay(100);
  ESP.restart();
}

static void processSerialCommand(const String &command) {
  if (command == "HELP") {
    Serial.println(F("HELP: commands: SHOW CONFIG, SET CONFIG <key> <value>, RESET CONFIG, REBOOT, PORTAL| keys: prefix, pass, port, chan, staSsid, staPass"));
    return;
  }

  if (command == "SHOW CONFIG") {
    showConfig();
    return;
  }

  if (command == "REBOOT") {
    Serial.println(F("CFG: action: reboot"));
    delay(100);
    ESP.restart();
    return;
  }

  if (command == "RESET CONFIG") {
    resetConfig();
    return;
  }

  if (command == "PORTAL") {
    Serial.println(F("CFG: action: enter portal"));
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
    Serial.println("CFG: usage: SET CONFIG <key> <value>");
    return;
  }

  String key = rest.substring(0, spaceIndex);
  String value = rest.substring(spaceIndex + 1);
  value.trim();
  if (value.length() == 0) {
    Serial.println("CFG: error: value required");
    return;
  }

  if (!setConfigValue(key, value)) {
    Serial.println("CFG: error: unknown key");
    return;
  }

  Serial.printf("CFG: saved| key: %s| value: %s| next: reboot\n", key.c_str(), value.c_str());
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
