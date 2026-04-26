#include <UPAMesh.h>

UPAMesh mesh;

void setup() {
  Serial.begin(115200);
  mesh.begin(UPA_MESH_REPEATER, "UPAMesh-A", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
