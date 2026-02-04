#include <UPAMesh.h>
#include <WiFi.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "repeater-1"

UPAMesh mesh(Role::Repeater, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint8_t findMeshChannel() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(50);

  int16_t n = WiFi.scanNetworks(false, true);
  int bestRssi = -1000;
  uint8_t bestChannel = 0;
  for (int16_t i = 0; i < n; ++i) {
    if (WiFi.SSID(i) != String(MESH_PREFIX)) {
      continue;
    }
    int rssi = WiFi.RSSI(i);
    if (rssi > bestRssi) {
      bestRssi = rssi;
      bestChannel = WiFi.channel(i);
    }
  }
  WiFi.scanDelete();

  return bestChannel == 0 ? MESH_CHANNEL : bestChannel;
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

  mesh.setChannel(findMeshChannel());
  mesh.begin();
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void loop() {
  mesh.loop();
}
