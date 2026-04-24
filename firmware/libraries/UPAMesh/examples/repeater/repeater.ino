#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 1

#define DEVICE_ID "repeater-1"

UPAMesh mesh(Role::Repeater, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint32_t receivedCount = 0;

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
  uint8_t hops = doc["hopCount"] | 0;
  receivedCount++;

  if (receivedCount % 10 == 0) {
    Serial.printf("[RECV] count=%u lastHops=%u\n", receivedCount, hops);
  }
}

void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u\n", mesh.nodeId(), mesh.nodeCount());
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n=== Repeater ===");

  ReliabilityConfig config;
  config.maxRetries = 3;
  config.adaptiveTimeout = true;
  config.baseTimeoutPerHopMs = 150;
  config.enableHeartbeat = false;
  mesh.setConfig(config);

  mesh.onReceive(onReceive);
  mesh.onChangedConnections(onChangedConnections);

  mesh.begin();
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void loop() {
  mesh.loop();
}
