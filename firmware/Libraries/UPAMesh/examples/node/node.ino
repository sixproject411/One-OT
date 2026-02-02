#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char *MESH_PREFIX = "UPA-MESH";
static const char *MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char *DEVICE_ID = "node-1";

UPAMesh mesh(UPAMesh::Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

void sendStatus() {
  StaticJsonDocument<128> data;
  data["state"] = "ok";
  data["uptime"] = millis() / 1000;
  mesh.broadcast(data, "status");
}

Task taskStatus(TASK_SECOND * 2, TASK_FOREVER, &sendStatus);

void setup() {
  Serial.begin(115200);
  mesh.begin();
  mesh.onReceive([](const JsonDocument &doc) {
    const char *type = doc["type"] | "";
    if (strcmp(type, "control") == 0) {
      int state = doc["data"]["state"] | 0;
      Serial.print("control:");
      Serial.println(state);
    }
  });
  mesh.scheduler().addTask(taskStatus);
  taskStatus.enable();
}

void loop() {
  mesh.loop();
}
