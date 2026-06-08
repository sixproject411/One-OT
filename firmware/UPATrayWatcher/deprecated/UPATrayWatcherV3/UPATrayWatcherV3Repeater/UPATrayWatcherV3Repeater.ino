#define _TASK_THREAD_SAFE 1
#include <UPAMesh.h>

UPAMesh mesh;

void setup() {
  Serial.begin(115200);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_REPEATER, "UPA-TrayWatcher", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
