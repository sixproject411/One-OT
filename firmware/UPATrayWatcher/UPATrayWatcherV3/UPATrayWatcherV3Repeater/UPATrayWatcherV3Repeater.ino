#define _TASK_THREAD_SAFE 1
#include <UPAMesh.h>

UPAMesh mesh;

void setup() {
  mesh.begin(UPA_MESH_REPEATER, "UPA-TrayWatcher", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
