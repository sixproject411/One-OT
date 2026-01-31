void handleUsbSerialCommand(const String &line) {
  if (line.length() == 0) {
    return;
  }

  if (line.equalsIgnoreCase("NODES")) {
    SimpleList<uint32_t> nodes = mesh.getNodeList();
    Serial.print("Nodes: ");
    Serial.println(nodes.size());
    for (auto &&node : nodes) {
      Serial.println(node);
    }
    return;
  }

  if (line.startsWith("PULSE ")) {
    int firstSpace = line.indexOf(' ');
    int secondSpace = line.indexOf(' ', firstSpace + 1);
    if (secondSpace < 0) {
      Serial.println("PULSE <deviceId> <ms>");
      return;
    }
    String deviceId = line.substring(firstSpace + 1, secondSpace);
    int pulseMs = line.substring(secondSpace + 1).toInt();
    sendControl(deviceId, pulseMs, -1, -1, 1);
    return;
  }

  if (line.startsWith("CONTROL ")) {
    int firstSpace = line.indexOf(' ');
    int secondSpace = line.indexOf(' ', firstSpace + 1);
    if (secondSpace < 0) {
      Serial.println("CONTROL <deviceId> <state>");
      return;
    }
    String deviceId = line.substring(firstSpace + 1, secondSpace);
    int state = line.substring(secondSpace + 1).toInt();
    sendControl(deviceId, -1, -1, -1, state);
    return;
  }

  if (line.equalsIgnoreCase("HELP")) {
    Serial.println("Commands: NODES | PULSE <deviceId> <ms> | CONTROL <deviceId> <state>");
    return;
  }

  Serial.println("Commands: NODES | PULSE <deviceId> <ms> | CONTROL <deviceId> <state>");
}

void handleUsbSerial() {
  if (!Serial.available()) {
    return;
  }

  String line = Serial.readStringUntil('\n');
  line.trim();
  handleUsbSerialCommand(line);
}
