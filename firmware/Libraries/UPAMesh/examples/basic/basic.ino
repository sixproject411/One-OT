#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "device-1";
static const uint32_t INTERVAL_MS = 5000;

UPAMesh mesh(UPAMesh::Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL, INTERVAL_MS);

void setup() {
  Serial.begin(115200);
  mesh.onReceive([](const JsonDocument &doc) {
    serializeJson(doc, Serial);
    Serial.println();
  });
  StaticJsonDocument<64> data;
  data["msg"] = "hello";
  mesh.setData(data, UPAMesh::MsgType::Hello);
  mesh.begin();
}

void loop() {
  mesh.loop();
}
