#include <ArduinoJson.h>
#include <painlessMesh.h>

#include "Config.h"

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
