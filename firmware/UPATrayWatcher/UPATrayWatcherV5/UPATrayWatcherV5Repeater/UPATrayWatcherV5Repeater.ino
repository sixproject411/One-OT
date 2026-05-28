#define _TASK_THREAD_SAFE 1
#include <Preferences.h>
#include <UPAMesh.h>
#include "Config.h"

UPAMesh mesh;
Preferences meshPrefs;
String meshPrefix = "";
String meshPassword = "";
uint16_t meshPort = 0;
uint8_t meshChannel = DEFAULT_MESH_CHANNEL;
String serialInputBuffer = "";

void setup() {
  Serial.begin(SERIAL_BAUD);
  initMeshPrefs();
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_REPEATER, meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, 1);
}

void loop() {
  handleSerialInput();
  mesh.loop();
}
