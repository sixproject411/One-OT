#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "gateway-1";
static const uint32_t HELLO_INTERVAL_MS = 5000;

UPAMesh mesh(UPAMesh::Role::Gateway, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

void setup() {
  Serial.begin(115200);
  randomSeed(micros());
  mesh.onReceive([](UPAMesh::MsgType type, uint32_t from, const JsonDocument &doc) {
    if (type == UPAMesh::MsgType::Status) {
      Serial.print("status:");
      serializeJson(doc, Serial);
      Serial.println();
      if (from != 0) {
        StaticJsonDocument<128> data;
        data["relay"] = random(0, 2);
        data["target"] = random(10, 101);
        mesh.sendNow(from, UPAMesh::MsgType::Control, data);
      }
    } else if (type == UPAMesh::MsgType::Ack) {
      Serial.print("ack:");
      serializeJson(doc, Serial);
      Serial.println();
    }
  });
  StaticJsonDocument<64> data;
  data["status"] = "online";
  mesh.setPeriodic(UPAMesh::MsgType::Hello, HELLO_INTERVAL_MS);
  mesh.setPeriodicData(UPAMesh::MsgType::Hello, data);
  mesh.begin();
}

void loop() {
  mesh.loop();
}
