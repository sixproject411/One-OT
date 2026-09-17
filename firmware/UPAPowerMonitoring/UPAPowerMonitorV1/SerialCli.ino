void serviceSerialCli() {
  if (!Serial.available()) return;
  String command = Serial.readStringUntil('\n');
  command.trim();
  command.toUpperCase();

  if (command == "SHOW") {
    JsonDocument doc;
    buildReadingJson(doc);
    serializeJsonPretty(doc, Serial);
    Serial.println();
  } else if (command == "POLL") {
    pollRequested = true;
    Serial.println("Poll queued");
  } else if (command == "REBOOT") {
    Serial.println("Rebooting");
    delay(50);
    ESP.restart();
  } else {
    Serial.println("Commands: SHOW, POLL, REBOOT");
  }
}
