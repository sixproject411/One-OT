#define _TASK_THREAD_SAFE 1
#include <UPAMesh.h>

UPAMesh mesh;

void handleReceive(uint32_t from, const String &msg) {
  Serial.printf("[%u] %s\n", from, msg.c_str());
}

void setup() {
  Serial.begin(115200);
  mesh.onReceive(handleReceive);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_BRIDGE, "UPA-TrayWatcher", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
