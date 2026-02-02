#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "gateway-1";

UPAMesh mesh(UPAMesh::Role::Gateway, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

void sendAnnounce() {
  mesh.announce();
}

Task taskAnnounce(TASK_SECOND * 5, TASK_FOREVER, &sendAnnounce);

void setup() {
  Serial.begin(115200);
  mesh.begin();
  mesh.onReceive([](const JsonDocument &doc) {
    serializeJson(doc, Serial);
    Serial.println();
  });
  mesh.onNewConnection([](uint32_t nodeId) {
    Serial.print("join:");
    Serial.println(nodeId);
  });
  mesh.scheduler().addTask(taskAnnounce);
  taskAnnounce.enable();
}

void loop() {
  mesh.loop();
}
