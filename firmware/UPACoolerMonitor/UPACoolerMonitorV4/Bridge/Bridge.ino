#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define FIREBASE_ASYNC_QUEUE_LIMIT 13

#include <Arduino.h>
#include <FirebaseClient.h>
#include <FirebaseJson.h>
#include <painlessMesh.h>
#include <WiFi.h>
#include <time.h>
#include "ExampleFunctions.h"
#include "Config.h"

struct DeviceEntry {
  bool active;
  String deviceId;
  uint32_t nodeId;
  String name;
  String location;
  String firmware;
  bool infoSent;
  unsigned long lastStatusUploadMs;
  unsigned long lastControlPollMs;
  int lastControlState;
  unsigned long lastControlTriggerMs;
  String lastLedState;
  uint64_t lastRequestedAt;
  String pendingMsgId;
  String pendingPayload;
  unsigned long pendingSentMs;
  uint8_t pendingRetryCount;
  bool pendingActive;
};

painlessMesh mesh;

SSL_CLIENT ssl_client;
using FirebaseAsyncClient = AsyncClientClass;
FirebaseAsyncClient aClient(ssl_client);
UserAuth user_auth(API_KEY, USER_EMAIL, USER_PASSWORD, 3000);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult firebaseResult;
AsyncResult controlResult;

DeviceEntry devices[MAX_DEVICES];
size_t deviceCount = 0;
bool firebaseInitialized = false;
bool timeReady = false;
String pendingControlDeviceId = "";
unsigned long lastAnnounceMs = 0;
String serialInputBuffer = "";
bool debugSerial = false;
bool debugFirebase = false;
bool debugMeshTx = false;
bool debugMeshRx = false;

void setup() {
  Serial.begin(SERIAL_BAUD);
  pinMode(WIFI_LED_PIN, OUTPUT);
  digitalWrite(WIFI_LED_PIN, WIFI_LED_OFF_LEVEL);
  setupMesh();
}

void loop() {
  mesh.update();
  handleSerialInput();
  updateWifiIndicator();
  announceBridgeIfDue();
  handleFirebaseTasks();
}
