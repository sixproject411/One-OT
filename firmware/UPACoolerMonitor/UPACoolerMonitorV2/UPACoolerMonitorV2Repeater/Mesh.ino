void initMesh() {
  mesh.setDebugMsgTypes(ERROR | STARTUP);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, &userScheduler, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.onReceive(&receivedCallback);
  mesh.setContainsRoot(true);
}

void receivedCallback(uint32_t from, String &msg) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    Serial.print("RX parse error from ");
    Serial.println(from);
    return;
  }
  const char *type = doc["type"] | "";
  Serial.print("RX ");
  Serial.print(type);
  Serial.print(" from=");
  Serial.println(from);
}
