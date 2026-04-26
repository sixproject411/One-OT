#include <UPAMesh.h>

UPAMesh mesh;

void handleReceive(uint32_t from, const String& msg) {
  Serial.printf("from %u: %s\n", from, msg.c_str());
}

void setup() {
  Serial.begin(115200);
  mesh.onReceive(handleReceive);
  mesh.begin(UPA_MESH_NODE, "UPAMesh-A", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();

  static unsigned long lastSentAt = 0;
  unsigned long now = millis();
  if (now - lastSentAt >= 5000) {
    mesh.sendToBridge("hello from node");
    lastSentAt = now;
  }
}
