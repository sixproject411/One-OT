#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "node-1";
static const uint32_t INTERVAL_MS = 0;
static const uint32_t STATUS_INTERVAL_MS = 2000;

UPAMesh mesh(UPAMesh::Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL, INTERVAL_MS);

uint32_t lastStatusMs = 0;

void updateStatusData() {
  StaticJsonDocument<128> data;
  data["temp"] = random(20, 31);
  data["rpm"] = random(900, 1201);
  data["voltage"] = random(220, 241);
  mesh.setData(data, UPAMesh::MsgType::Status);
}

void sendStatus() {
  updateStatusData();
  mesh.broadcast();
}

void setup() {
  Serial.begin(115200);
  randomSeed(micros());
  mesh.onReceive([](const JsonDocument &doc) {
    if (UPAMesh::isType(doc, UPAMesh::MsgType::Control)) {
      uint32_t from = doc["from"] | 0;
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
        mesh.setData(ack, UPAMesh::MsgType::Ack);
        mesh.send(from);
        updateStatusData();
      }
    }
  });
  updateStatusData();
  mesh.begin();
}

void loop() {
  mesh.loop();
  uint32_t now = millis();
  if (now - lastStatusMs >= STATUS_INTERVAL_MS) {
    lastStatusMs = now;
    sendStatus();
  }
}
