#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "gateway-1";
static const uint32_t INTERVAL_MS = 0;
static const uint32_t HELLO_INTERVAL_MS = 5000;
static const uint32_t CONTROL_INTERVAL_MS = 10000;

UPAMesh mesh(UPAMesh::Role::Gateway, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL, INTERVAL_MS);

uint32_t lastNodeId = 0;
uint32_t lastHelloMs = 0;
uint32_t lastControlMs = 0;

void sendHello() {
  StaticJsonDocument<64> data;
  data["status"] = "online";
  mesh.setData(data, UPAMesh::MsgType::Hello);
  mesh.broadcast();
}

void sendControl() {
  if (lastNodeId == 0) {
    return;
  }
  StaticJsonDocument<128> data;
  data["relay"] = random(0, 2);
  data["target"] = random(10, 101);
  mesh.setData(data, UPAMesh::MsgType::Control);
  mesh.send(lastNodeId);
}

void setup() {
  Serial.begin(115200);
  randomSeed(micros());
  mesh.onReceive([](const JsonDocument &doc) {
    uint32_t from = doc["from"] | 0;
    if (from != 0) {
      lastNodeId = from;
    }
    if (UPAMesh::isType(doc, UPAMesh::MsgType::Status)) {
      Serial.print("status:");
      serializeJson(doc, Serial);
      Serial.println();
    } else if (UPAMesh::isType(doc, UPAMesh::MsgType::Ack)) {
      Serial.print("ack:");
      serializeJson(doc, Serial);
      Serial.println();
    }
  });
  mesh.begin();
}

void loop() {
  mesh.loop();
  uint32_t now = millis();
  if (now - lastHelloMs >= HELLO_INTERVAL_MS) {
    lastHelloMs = now;
    sendHello();
  }
  if (now - lastControlMs >= CONTROL_INTERVAL_MS) {
    lastControlMs = now;
    sendControl();
  }
}
