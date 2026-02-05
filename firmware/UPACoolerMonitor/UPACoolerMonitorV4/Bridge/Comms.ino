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
      if (command == "DEBUG_ON" || command == "DEBUG_SERIAL_ON") {
        debugSerial = true;
      }
      if (command == "DEBUG_OFF" || command == "DEBUG_SERIAL_OFF") {
        debugSerial = false;
      }
      if (command == "DEBUG_FIREBASE_ON") {
        debugFirebase = true;
      }
      if (command == "DEBUG_FIREBASE_OFF") {
        debugFirebase = false;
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
      if (command == "HELP") {
        printHelp();
      }
    } else if (ch != '\r') {
      serialInputBuffer += ch;
    }
  }
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  DEBUG_SERIAL_ON  : enable serial logging"));
  Serial.println(F("  DEBUG_SERIAL_OFF : disable serial logging"));
  Serial.println(F("  DEBUG_FIREBASE_ON: enable firebase logging"));
  Serial.println(F("  DEBUG_FIREBASE_OFF: disable firebase logging"));
  Serial.println(F("  DEBUG_MESH_ON    : enable mesh rx/tx logging"));
  Serial.println(F("  DEBUG_MESH_OFF   : disable mesh rx/tx logging"));
  Serial.println(F("  DEBUG_MESH_RX_ON : enable mesh rx logging"));
  Serial.println(F("  DEBUG_MESH_RX_OFF: disable mesh rx logging"));
  Serial.println(F("  DEBUG_MESH_TX_ON : enable mesh tx logging"));
  Serial.println(F("  DEBUG_MESH_TX_OFF: disable mesh tx logging"));
  Serial.println(F("  DEBUG_STATUS     : show debug flags"));
  Serial.println(F("  DEBUG_ON         : alias for DEBUG_SERIAL_ON"));
  Serial.println(F("  DEBUG_OFF        : alias for DEBUG_SERIAL_OFF"));
  Serial.println(F("  HELP             : show this list"));
}

void printDebugStatus() {
  Serial.println(F("DEBUG:"));
  Serial.print(F("  SERIAL: "));
  Serial.println(debugSerial ? F("ON") : F("OFF"));
  Serial.print(F("  FIREBASE: "));
  Serial.println(debugFirebase ? F("ON") : F("OFF"));
  Serial.print(F("  MESH_RX: "));
  Serial.println(debugMeshRx ? F("ON") : F("OFF"));
  Serial.print(F("  MESH_TX: "));
  Serial.println(debugMeshTx ? F("ON") : F("OFF"));
}
