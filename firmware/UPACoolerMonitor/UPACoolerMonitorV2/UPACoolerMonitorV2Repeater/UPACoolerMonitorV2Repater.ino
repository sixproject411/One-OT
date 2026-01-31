#include <ArduinoJson.h>
#include <painlessMesh.h>

#define SERIAL_BAUD 115200
#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

Scheduler userScheduler;
painlessMesh mesh;

void receivedCallback(uint32_t from, String &msg);

void receivedCallback(uint32_t from, String &msg) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    Serial.print("RX parse error from ");
    Serial.println(from);
    return;
  }
  const char *type = doc["type"] | "";
  Serial.print("RX ");
  Serial.print(type);
  Serial.print(" from=");
  Serial.println(from);
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.setTimeout(20);

  mesh.setDebugMsgTypes(ERROR | STARTUP);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, &userScheduler, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.onReceive(&receivedCallback);
  mesh.setContainsRoot(true);
}

void loop() {
  mesh.update();
}
