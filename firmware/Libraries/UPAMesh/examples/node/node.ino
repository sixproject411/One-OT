#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "node-1";
static const uint32_t INTERVAL_MS = 2000;

UPAMesh mesh(UPAMesh::Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL, INTERVAL_MS);

void setup() {
  Serial.begin(115200);
  mesh.onReceive([](const JsonDocument &doc) {
    const char *type = doc["type"] | "";
    if (strcmp(type, "control") == 0) {
      int state = doc["data"]["state"] | 0;
      Serial.print("control:");
      Serial.println(state);
    }
  });
  StaticJsonDocument<128> data;
  data["state"] = "ok";
  mesh.setData(data, "status");
  mesh.begin();
}

void loop() {
  mesh.loop();
}
