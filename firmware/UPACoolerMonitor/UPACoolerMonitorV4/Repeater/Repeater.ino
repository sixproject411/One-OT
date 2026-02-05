#include <Arduino.h>
#include <painlessMesh.h>
#include "Config.h"

painlessMesh mesh;

void setup() {
  Serial.begin(SERIAL_BAUD);
  mesh.setDebugMsgTypes(ERROR | STARTUP | CONNECTION);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.setContainsRoot(true);
}

void loop() {
  mesh.update();
}
