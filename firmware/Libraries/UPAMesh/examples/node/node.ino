#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "node-1";
static const uint32_t STATUS_INTERVAL_MS = 2000;

UPAMesh mesh(UPAMesh::Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

void setup() {
  Serial.begin(115200);
  randomSeed(micros());
  mesh.onReceive([](UPAMesh::MsgType type, uint32_t from, const JsonDocument &doc) {
    if (type == UPAMesh::MsgType::Control) {
      int relay = doc["data"]["relay"] | 0;
      int target = doc["data"]["target"] | 0;
      Serial.print("control:");
      Serial.print(relay);
      Serial.print(":");
      Serial.println(target);
      if (from != 0) {
        StaticJsonDocument<96> ack;
        ack["ok"] = true;
        ack["relay"] = relay;
        ack["target"] = target;
        mesh.sendNow(from, UPAMesh::MsgType::Ack, ack);
        StaticJsonDocument<128> status;
        status["temp"] = random(20, 31);
        status["rpm"] = random(900, 1201);
        status["voltage"] = random(220, 241);
        status["relay"] = relay;
        mesh.setPeriodicData(UPAMesh::MsgType::Status, status);
      }
    }
  });
  StaticJsonDocument<128> data;
  data["temp"] = random(20, 31);
  data["rpm"] = random(900, 1201);
  data["voltage"] = random(220, 241);
  mesh.setPeriodic(UPAMesh::MsgType::Status, STATUS_INTERVAL_MS);
  mesh.setPeriodicData(UPAMesh::MsgType::Status, data);
  mesh.begin();
}

void loop() {
  mesh.loop();
}
