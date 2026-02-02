#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "device-1";
static const uint32_t HELLO_INTERVAL_MS = 5000;

UPAMesh mesh(UPAMesh::Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

void setup() {
  Serial.begin(115200);
  mesh.onReceive([](UPAMesh::MsgType type, uint32_t from, const JsonDocument &doc) {
    serializeJson(doc, Serial);
    Serial.println();
  });
  StaticJsonDocument<64> data;
  data["msg"] = "hello";
  mesh.setPeriodic(UPAMesh::MsgType::Hello, HELLO_INTERVAL_MS);
  mesh.setPeriodicData(UPAMesh::MsgType::Hello, data);
  mesh.begin();
}

void loop() {
  mesh.loop();
}
