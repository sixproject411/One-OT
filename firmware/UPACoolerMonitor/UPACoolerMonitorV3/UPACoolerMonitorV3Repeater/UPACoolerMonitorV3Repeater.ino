#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "repeater-1"

UPAMesh mesh(Role::Repeater, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u\n", mesh.nodeId(), mesh.nodeCount());
}

void setup() {
  Serial.begin(115200);

  ReliabilityConfig config;
  config.maxRetries = 3;
  config.adaptiveTimeout = true;
  config.baseTimeoutPerHopMs = 150;
  config.enableHeartbeat = false;
  mesh.setConfig(config);

  mesh.onChangedConnections(onChangedConnections);
  mesh.begin();
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void loop() {
  mesh.loop();
}
