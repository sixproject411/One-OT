#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "bridge-1";
static const uint32_t INTERVAL_MS = 5000;

static const char *STA_SSID = "your-ssid";
static const char *STA_PASSWORD = "your-password";

UPAMesh mesh(UPAMesh::Role::Bridge, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL, INTERVAL_MS);

void setup() {
  Serial.begin(115200);
  mesh.setBridgeCredentials(STA_SSID, STA_PASSWORD);
  mesh.onReceive([](const JsonDocument &doc) {
    serializeJson(doc, Serial);
    Serial.println();
  });
  StaticJsonDocument<64> data;
  data["status"] = "online";
  mesh.setData(data, "hello");
  mesh.begin();
}

void loop() {
  mesh.loop();
}
