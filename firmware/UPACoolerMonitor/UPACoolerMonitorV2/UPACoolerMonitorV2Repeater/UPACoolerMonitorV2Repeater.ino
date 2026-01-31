#include <ArduinoJson.h>
#include <painlessMesh.h>

#define SERIAL_BAUD 115200
#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

Scheduler userScheduler;
painlessMesh mesh;

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.setTimeout(20);
  initMesh();
}

void loop() {
  mesh.update();
}
