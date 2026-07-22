static void loadMeshPrefs() {
  meshPrefix = meshPrefs.getString("prefix", DEFAULT_MESH_PREFIX);
  meshPassword = meshPrefs.getString("pass", DEFAULT_MESH_PASSWORD);
  meshPort = static_cast<uint16_t>(meshPrefs.getUInt("port", DEFAULT_MESH_PORT));
  meshChannel = meshPrefs.getUChar("chan", DEFAULT_MESH_CHANNEL);
  stationSsid = meshPrefs.getString("staSsid", DEFAULT_STATION_SSID);
  stationPassword = meshPrefs.getString("staPass", DEFAULT_STATION_PASSWORD);
  bridgeDevId = meshPrefs.getString("bridgeDevId", DEFAULT_BRIDGE_ID);
}

static String getDefaultBridgeDevId() {
  uint32_t suffix = static_cast<uint32_t>(ESP.getEfuseMac() & 0xFFFFFF);
  char buf[10];
  snprintf(buf, sizeof(buf), "BR-%06lX", static_cast<unsigned long>(suffix));
  return String(buf);
}

static bool isBridgeDevIdValid(const String &value) {
  if (value.length() == 0 || value.length() > BRIDGE_ID_MAX_LEN) {
    return false;
  }

  for (size_t i = 0; i < value.length(); i++) {
    const char c = value.charAt(i);
    if (!isalnum(c) && c != '-') {
      return false;
    }
  }

  return true;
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
  if (!meshPrefs.isKey("bridgeDevId")) {
    meshPrefs.putString("bridgeDevId", getDefaultBridgeDevId());
  }
  loadMeshPrefs();
  meshPrefs.end();
}

void loadBridgeBootCount() {
  bridgePrefs.begin("upa-reset", true);
  bridgeBootCount = bridgePrefs.getULong("bootCnt", 0UL);
  bridgePrefs.end();
}

void saveBridgeBootCount() {
  bridgePrefs.begin("upa-reset", false);
  bridgePrefs.putULong("bootCnt", bridgeBootCount);
  bridgePrefs.end();
}

static void showConfig() {
  Serial.printf("CFG: bridgeDevId: %s| prefix: %s| pass: %s| port: %u| chan: %u| staSsid: %s| staPass: %s\n", bridgeDevId.c_str(), meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, stationSsid.c_str(), stationPassword.c_str());
}

void showAllConfig() {
  Serial.printf("BOOTCFG: role: bridge| bridgeDevId: %s| prefix: %s| pass: %s| port: %u| chan: %u| staSsid: %s| staPass: %s\n", bridgeDevId.c_str(), meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, stationSsid.c_str(), stationPassword.c_str());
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
  } else if (key == "bridgeDevId") {
    if (!isBridgeDevIdValid(value)) {
      updated = false;
    } else {
      meshPrefs.putString("bridgeDevId", value);
    }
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
    Serial.println(F("HELP: commands: SHOW CONFIG, SET CONFIG <key> <value>, RESET CONFIG, REBOOT, PORTAL| keys: bridgeDevId, prefix, pass, port, chan, staSsid, staPass"));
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
