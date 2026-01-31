#include <ArduinoJson.h>
#include <painlessMesh.h>

#include "Config.h"

Scheduler userScheduler;
painlessMesh mesh;

void sendAnnounce();

Task taskAnnounce(TASK_SECOND * 5, TASK_FOREVER, &sendAnnounce);

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.setTimeout(20);
  initMesh();
  userScheduler.addTask(taskAnnounce);
  taskAnnounce.enable();
}

void loop() {
  mesh.update();
  handleUsbSerial();
}
