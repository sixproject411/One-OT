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
  } else if (commandUpper == "POLL") {
    pollRequested = true;
    Serial.println("Poll queued");
  } else if (commandUpper == "REBOOT") {
    Serial.println("Rebooting");
    delay(50);
    ESP.restart();
  } else if (commandUpper == "PORTAL") {
    setPortalRequestFlag();
  } else if (commandUpper == "SHOW CONFIG") {
    Serial.printf("Config: ssid=%s deviceId=%s firebaseEmail=%s portal=%s\n", stationSsid.c_str(), deviceId.c_str(), firebaseEmail.c_str(), CONFIG_PORTAL_SSID);
  } else if (commandUpper.startsWith("SET CONFIG ")) {
    String rest = command.substring(11);
    const int separator = rest.indexOf(' ');
    if (separator <= 0) {
      Serial.println("Usage: SET CONFIG <ssid|password|deviceId|firebaseEmail|firebasePassword> <value>");
      return;
    }
    String key = rest.substring(0, separator);
    key.toUpperCase();
    const String value = rest.substring(separator + 1);
    String ssid = stationSsid;
    String password = stationPassword;
    String id = deviceId;
    String email = firebaseEmail;
    String fbPassword = firebasePassword;
    if (key == "SSID") ssid = value;
    else if (key == "PASSWORD") password = value;
    else if (key == "DEVICEID") id = value;
    else if (key == "FIREBASEEMAIL") email = value;
    else if (key == "FIREBASEPASSWORD") fbPassword = value;
    else {
      Serial.println("Unknown config key");
      return;
    }
    if (!isValidDeviceId(id)) {
      Serial.println("Invalid deviceId");
      return;
    }
    savePowerConfig(ssid, password, id, email, fbPassword);
    Serial.println("Config saved");
  } else {
    Serial.println("Commands: SHOW, POLL, SHOW CONFIG, SET CONFIG <key> <value>, PORTAL, REBOOT");
  }
}
