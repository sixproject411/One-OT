#define _TASK_THREAD_SAFE 1
#include <UPAMesh.h>
#include "Config.h"

UPAMesh mesh;

void setup() {
  Serial.begin(SERIAL_BAUD);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_REPEATER, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL, 1);
}

void loop() {
  mesh.loop();
}
