#include <UPAMesh.h>

UPAMesh mesh;

void handleReceive(uint32_t from, const String& msg) {
  Serial.printf("from %u: %s\n", from, msg.c_str());
}

void setup() {
  Serial.begin(115200);
  mesh.setStationConfig("FactoryWiFi", "password123");
  mesh.onReceive(handleReceive);
  mesh.begin(UPA_MESH_BRIDGE, "UPAMesh-A", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
