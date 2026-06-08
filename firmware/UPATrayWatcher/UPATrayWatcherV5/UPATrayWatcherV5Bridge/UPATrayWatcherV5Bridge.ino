#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define _TASK_THREAD_SAFE 1

#include <time.h>
#include <Preferences.h>
#include <WiFi.h>
#include <FirebaseJson.h>
#include <UPAMesh.h>
#include <LittleFS.h>
#include <DNSServer.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <Update.h>
#include "ExampleFunctions.h"
#include "Config.h"

struct DeviceAlarmState {
  String deviceId;
  uint8_t lastAlarm;
  uint32_t lastLoggedBootCount;
};

struct DeviceEntry {
  bool active;
  String deviceId;
  uint32_t nodeId;
  int bufferedRR;
  bool hasBufferedRR;
  unsigned long bufferedHoldMs;
  bool hasBufferedHoldMs;
  unsigned long bufferedWarn[5];
  bool hasBufferedWarn;
  unsigned long bufferedSendIvl;
  bool hasBufferedSendIvl;
  unsigned long bufferedDhtIvl;
  bool hasBufferedDhtIvl;
  unsigned long bufferedDetThr;
  bool hasBufferedDetThr;
  unsigned long bufferedDebMs;
  bool hasBufferedDebMs;
  bool bufferedInv1;
  bool hasBufferedInv1;
  bool bufferedInv2;
  bool hasBufferedInv2;
  unsigned long lastControlPollMs;
  uint64_t lastAckedRequestedAt;
  uint64_t pendingRequestedAt;
  String pendingMsgId;
  String pendingPayload;
  unsigned long pendingSentMs;
  uint8_t pendingRetryCount;
  bool pendingActive;
};

UPAMesh mesh;
Preferences bridgePrefs;
Preferences meshPrefs;
String meshPrefix = "";
String meshPassword = "";
uint16_t meshPort = 0;
uint8_t meshChannel = DEFAULT_MESH_CHANNEL;
String stationSsid = "";
String stationPassword = "";
String serialInputBuffer = "";

SSL_CLIENT ssl_client;
using FirebaseAsyncClient = AsyncClientClass;
FirebaseAsyncClient aClient(ssl_client);
UserAuth userAuth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult fbResult;
AsyncResult controlResult;
AsyncResult bridgeCommandResult;

bool fbInitialized = false;
bool timeReady = false;
DeviceAlarmState deviceAlarmStates[FIREBASE_ASYNC_QUEUE_LIMIT];
size_t deviceAlarmStateCount = 0;
DeviceEntry devices[FIREBASE_ASYNC_QUEUE_LIMIT];
size_t deviceCount = 0;
String pendingControlDeviceId = "";
unsigned long pendingControlSinceMs = 0;
uint64_t lastBridgeHistoryResetAckedAt = 0;
unsigned long lastBridgeCommandPollMs = 0;

void setup() {
  Serial.begin(SERIAL_BAUD);
  initConfigButton();
  initMeshPrefs();
  showAllConfig();
  if (shouldStartConfigPortal()) {
    startConfigPortal();
    return;
  }
  uint8_t channel = meshChannel;
  mesh.setStationConfig(stationSsid.c_str(), stationPassword.c_str());
  mesh.onReceive(handleReceive);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_BRIDGE, meshPrefix.c_str(), meshPassword.c_str(), meshPort, channel, 1);
}

void loop() {
  unsigned long nowMs = millis();
  handleConfigButton(nowMs);

  if (configPortalActive()) {
    updateConfigLed(nowMs);
    updateConfigPortal(nowMs);
    return;
  }

  handleSerialInput();
  mesh.loop();
  handleFirebaseTasks();

  static unsigned long lastStatusLogAt = 0;
  if (nowMs - lastStatusLogAt >= 10000) {
    lastStatusLogAt = nowMs;
    Serial.printf("STATUS: WiFi=%s FB=%d ready=%d q=%u\n",
                  WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
                  fbInitialized, app.ready(), aClient.taskCount());
  }
}
