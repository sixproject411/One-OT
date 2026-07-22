#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define _TASK_THREAD_SAFE 1

#include <time.h>
#include <Preferences.h>
#include <WiFi.h>
#include "esp_system.h"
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

struct CrashContext {
  uint32_t magic;
  uint16_t version;
  uint16_t length;
  uint32_t bootCount;
  uint32_t uptimeMs;
  uint32_t freeHeap;
  uint32_t minFreeHeap;
  int32_t core;
  uint32_t pc;
  uint8_t backtraceLen;
  bool backtraceCorrupt;
  bool backtraceContinues;
  uint32_t backtrace[CRASH_BACKTRACE_MAX];
  char reason[CRASH_REASON_MAX_LEN];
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
String bridgeDevId = "";
String serialInputBuffer = "";

SSL_CLIENT ssl_client;
using FirebaseAsyncClient = AsyncClientClass;
FirebaseAsyncClient aClient(ssl_client);
UserAuth userAuth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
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
uint64_t lastBridgeRebootAckedAt = 0;
unsigned long lastBridgeCommandPollMs = 0;
uint8_t lastResetReason = ESP_RST_POWERON;
uint32_t bridgeBootCount = 0;
bool bridgeResetHistoryPending = false;

RTC_NOINIT_ATTR CrashContext previousCrashContext;

static bool crashContextAvailable = false;
static unsigned long lastCrashReportAttemptAt = 0;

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
  loadBridgeBootCount();
  lastResetReason = esp_reset_reason();
  initCrashLog();
  printBridgeResetReason();
  printPreviousCrashContext();
  bridgeBootCount++;
  saveBridgeBootCount();
  bridgeResetHistoryPending = true;
  Serial.printf("BOOT: count: %lu| reason: %u| bridge: %s\n", bridgeBootCount, lastResetReason, bridgeDevId.c_str());
  uint8_t channel = meshChannel;
  mesh.setStationConfig(stationSsid.c_str(), stationPassword.c_str());
  mesh.onReceive(handleReceive);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_BRIDGE, meshPrefix.c_str(), meshPassword.c_str(), meshPort, channel, 1);
}

void loop() {
  unsigned long nowMs = millis();

  if (configPortalActive()) {
    return;
  }

  handleSerialInput();
  mesh.loop();
  handleFirebaseTasks();

  static unsigned long lastStatusLogAt = 0;
  if (nowMs - lastStatusLogAt >= 10000) {
    lastStatusLogAt = nowMs;
    printBridgeStatusLine();
  }
}
