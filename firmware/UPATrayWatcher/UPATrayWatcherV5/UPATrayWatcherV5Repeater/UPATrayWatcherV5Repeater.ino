#define _TASK_THREAD_SAFE 1
#include <Preferences.h>
#include <UPAMesh.h>
#include <FirebaseJson.h>
#include <WiFi.h>
#include <LittleFS.h>
#include <DNSServer.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <Update.h>
#include "Config.h"

UPAMesh mesh;
Preferences meshPrefs;
String meshPrefix = "";
String meshPassword = "";
uint16_t meshPort = 0;
uint8_t meshChannel = DEFAULT_MESH_CHANNEL;
String serialInputBuffer = "";

void setup() {
  Serial.begin(SERIAL_BAUD);
  initConfigButton();
  initMeshPrefs();
  showAllConfig();
  const bool startPortalRequested = shouldStartConfigPortal();
  xTaskCreatePinnedToCore(buttonTask, "ButtonTask", 4096, NULL, 1, NULL, 0);
  if (startPortalRequested) {
    startConfigPortal();
    return;
  }
  disableCore1WDT();
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_REPEATER, meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, 1);
}

void loop() {
  unsigned long now = millis();

  if (configPortalActive()) {
    return;
  }

  handleSerialInput();
  mesh.loop();
}
