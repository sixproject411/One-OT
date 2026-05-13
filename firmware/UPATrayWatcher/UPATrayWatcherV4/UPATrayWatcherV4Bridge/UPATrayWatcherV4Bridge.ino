#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define _TASK_THREAD_SAFE 1

#include <time.h>
#include <WiFi.h>
#include <FirebaseJson.h>
#include <UPAMesh.h>
#include "ExampleFunctions.h"
#include "Config.h"

struct DeviceAlarmState {
  String deviceId;
  uint8_t lastAlarm;
};

UPAMesh mesh;

SSL_CLIENT ssl_client;
using FirebaseAsyncClient = AsyncClientClass;
FirebaseAsyncClient aClient(ssl_client);
UserAuth userAuth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult fbResult;

bool fbInitialized = false;
bool timeReady = false;
DeviceAlarmState deviceAlarmStates[FIREBASE_ASYNC_QUEUE_LIMIT];
size_t deviceAlarmStateCount = 0;

void setup() {
  Serial.begin(SERIAL_BAUD);
  uint8_t channel = detectRouterChannel();
  mesh.setStationConfig(STATION_SSID, STATION_PASSWORD);
  mesh.onReceive(handleReceive);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_BRIDGE, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, channel);
}

void loop() {
  mesh.loop();
  initFirebase();
  if (fbInitialized) {
    app.loop();
    processResult(fbResult);
    if (WiFi.status() != WL_CONNECTED) {
      aClient.stopAsync(true);
    }
  }

  static unsigned long lastStatusLogAt = 0;
  unsigned long nowMs = millis();
  if (nowMs - lastStatusLogAt >= 10000) {
    lastStatusLogAt = nowMs;
    Serial.printf("STATUS: WiFi=%s FB=%d ready=%d q=%u\n",
                  WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
                  fbInitialized, app.ready(), aClient.taskCount());
  }
}
