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
};

painlessMesh mesh;

SSL_CLIENT ssl_client;
using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);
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

String getDeviceBasePath(const String &deviceId) {
  return String("/projects/UPACoolerMonitor/devices/") + deviceId;
}

String getDeviceStatusPath(const String &deviceId) {
  return getDeviceBasePath(deviceId) + "/status";
}

String getDeviceInfoPath(const String &deviceId) {
  return getDeviceBasePath(deviceId) + "/info";
}

String getDeviceControlPath(const String &deviceId) {
  return getDeviceBasePath(deviceId) + "/control";
}

String getDeviceControlStatePath(const String &deviceId) {
  return getDeviceControlPath(deviceId) + "/state";
}

DeviceEntry *getDeviceById(const String &deviceId) {
  for (size_t i = 0; i < deviceCount; ++i) {
    if (devices[i].active && devices[i].deviceId == deviceId) {
      return &devices[i];
    }
  }
  return nullptr;
}

DeviceEntry *createDevice(const String &deviceId, uint32_t nodeId) {
  if (deviceCount >= MAX_DEVICES) {
    return nullptr;
  }
  DeviceEntry &entry = devices[deviceCount++];
  entry.active = true;
  entry.deviceId = deviceId;
  entry.nodeId = nodeId;
  entry.name = "";
  entry.location = "";
  entry.firmware = "";
  entry.infoSent = false;
  entry.lastStatusUploadMs = 0;
  entry.lastControlPollMs = 0;
  entry.lastControlState = 0;
  entry.lastControlTriggerMs = 0;
  entry.lastLedState = "";
  return &entry;
}

DeviceEntry *getOrCreateDevice(const String &deviceId, uint32_t nodeId) {
  DeviceEntry *entry = getDeviceById(deviceId);
  if (entry) {
    entry->nodeId = nodeId;
    return entry;
  }
  return createDevice(deviceId, nodeId);
}

bool getJsonString(FirebaseJson &json, const String &path, String &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<String>();
    return true;
  }
  return false;
}

bool getJsonInt(FirebaseJson &json, const String &path, int &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<int>();
    return true;
  }
  return false;
}

void processFirebaseResult(AsyncResult &aResult) {
  if (!aResult.isResult()) {
    return;
  }

  bool showQueue = false;

  if (aResult.isEvent()) {
    Firebase.printf("Event task: %s, msg: %s, code: %d\n", aResult.uid().c_str(), aResult.eventLog().message().c_str(), aResult.eventLog().code());
    showQueue = true;
  }

  if (aResult.isDebug()) {
    Firebase.printf("Debug task: %s, msg: %s\n", aResult.uid().c_str(), aResult.debug().c_str());
    showQueue = true;
  }

  if (aResult.isError()) {
    Firebase.printf("Error task: %s, msg: %s, code: %d\n", aResult.uid().c_str(), aResult.error().message().c_str(), aResult.error().code());
    showQueue = true;
  }

  if (aResult.available()) {
    Firebase.printf("task: %s, payload: %s\n", aResult.uid().c_str(), aResult.c_str());
    showQueue = true;
  }

  if (showQueue) {
    Serial.printf("Queue: %u\n", static_cast<unsigned>(aClient.taskCount()));
  }
}

bool canEnqueue() {
  return app.ready() && WiFi.status() == WL_CONNECTED && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f) {
    sec = 0x3afff4417f;
  }

  if (nano > 0x3b9ac9ff) {
    nano = 0x3b9ac9ff;
  }

  time_t now;
  struct tm ts;
  char buf[80];
  now = sec;
  ts = *localtime(&now);

  String format = "%Y-%m-%dT%H:%M:%S";

  if (nano > 0) {
    String fraction = String(double(nano) / 1000000000.0f, 9);
    fraction.remove(0, 1);
    format += fraction;
  }
  format += "Z";

  strftime(buf, sizeof(buf), format.c_str(), &ts);
  return buf;
}

void ensureTimeReady() {
  if (timeReady) {
    return;
  }
  uint32_t ts = get_ntp_time();
  if (ts > 0) {
    timeReady = true;
  }
}

String getFirestoreTimestamp() {
  time_t now = time(nullptr);
  if (now < 100000) {
    ensureTimeReady();
    now = time(nullptr);
  }
  return getTimestampString(static_cast<uint64_t>(now), 0);
}

uint64_t getEpochMillis() {
  time_t now = time(nullptr);
  if (now < 100000) {
    ensureTimeReady();
    now = time(nullptr);
    if (now < 100000) {
      return millis();
    }
  }
  return static_cast<uint64_t>(now) * 1000 + (millis() % 1000);
}

void firebaseInitIfReady() {
  if (firebaseInitialized) {
    return;
  }

  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  set_ssl_client_insecure_and_buffer(ssl_client);
  initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  app.getApp<Firestore::Documents>(Docs);
  Database.url(DATABASE_URL);
  firebaseInitialized = true;
  ensureTimeReady();
}

void publishDeviceInfo(DeviceEntry *device) {
  if (!device || device->infoSent || !canEnqueue()) {
    return;
  }

  JsonWriter writer;
  object_t obj1, obj2, obj3, payload;
  writer.create(obj1, "name", device->name);
  writer.create(obj2, "location", device->location);
  writer.create(obj3, "firmware", device->firmware);
  writer.join(payload, 3, obj1, obj2, obj3);
  Database.set<object_t>(aClient, getDeviceInfoPath(device->deviceId), payload, firebaseResult);
  device->infoSent = true;
}

void publishDeviceStatusIfDue(DeviceEntry *device, const String &ledState) {
  if (!device || !canEnqueue()) {
    return;
  }

  if (millis() - device->lastStatusUploadMs < FIREBASE_STATUS_INTERVAL_MS) {
    return;
  }

  device->lastStatusUploadMs = millis();
  uint64_t timestamp = getEpochMillis();

  JsonWriter writer;
  object_t obj1, obj2, payload;
  writer.create(obj1, "ledState", ledState);
  writer.create(obj2, "timestamp", number_t(timestamp));
  writer.join(payload, 2, obj1, obj2);
  Database.set<object_t>(aClient, getDeviceStatusPath(device->deviceId), payload, firebaseResult);
}

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}

void createBlinkHistoryEntry(DeviceEntry *device) {
  if (!device || !canEnqueue()) {
    return;
  }

  int wifiRssi = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000;

  Values::StringValue deviceIdValue(device->deviceId);
  Values::StringValue ledStateValue("blink");
  Values::StringValue locationValue(device->location);
  Values::StringValue firmwareValue(device->firmware);
  Values::IntegerValue wifiRssiValue(wifiRssi);
  Values::IntegerValue uptimeValue(static_cast<int64_t>(uptimeSeconds));
  Values::TimestampValue eventAtValue(getFirestoreTimestamp());

  Document<Values::Value> doc("deviceId", Values::Value(deviceIdValue));
  doc.add("ledState", Values::Value(ledStateValue));
  doc.add("eventAt", Values::Value(eventAtValue));
  doc.add("location", Values::Value(locationValue));
  doc.add("firmware", Values::Value(firmwareValue));
  doc.add("wifiRSSI", Values::Value(wifiRssiValue));
  doc.add("uptimeSeconds", Values::Value(uptimeValue));

  String docPath = String("projects/cooler-monitor/history/") + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, firebaseResult);
}

void processControlResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  if (pendingControlDeviceId.length() == 0) {
    return;
  }

  DeviceEntry *device = getDeviceById(pendingControlDeviceId);
  pendingControlDeviceId = "";
  if (!device) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  FirebaseJson json(payload);
  FirebaseJsonData data;
  bool hasAny = false;
  int state = 0;
  bool hasState = false;

  if (json.get(data, "state") && data.success) {
    state = data.to<int>();
    hasState = true;
    hasAny = true;
  }

  int pulseMs = 0;
  if (json.get(data, "pulseMs") && data.success) {
    pulseMs = data.to<int>();
    hasAny = true;
  }

  int feedbackMode = 0;
  if (json.get(data, "feedbackMode") && data.success) {
    feedbackMode = data.to<int>();
    hasAny = true;
  }

  int feedbackThreshold = 0;
  if (json.get(data, "feedbackThreshold") && data.success) {
    feedbackThreshold = data.to<int>();
    hasAny = true;
  }

  if (hasState) {
    unsigned long now = millis();
    if (state == 1) {
      if (device->lastControlState != 1) {
        device->lastControlTriggerMs = now;
        Database.set<int>(aClient, getDeviceControlStatePath(device->deviceId), 0, firebaseResult);
      } else if (device->lastControlTriggerMs > 0 && now - device->lastControlTriggerMs >= FIREBASE_CONTROL_RESET_MS) {
        Database.set<int>(aClient, getDeviceControlStatePath(device->deviceId), 0, firebaseResult);
        device->lastControlTriggerMs = 0;
      }
    } else {
      device->lastControlTriggerMs = 0;
    }
    device->lastControlState = state;
  }

  if (!hasAny) {
    return;
  }

  if (device->nodeId == 0 || !mesh.isConnected(device->nodeId)) {
    return;
  }

  FirebaseJson out;
  out.set("type", "control");
  out.set("deviceId", device->deviceId);
  if (hasState) {
    out.set("payload/state", state);
  }
  if (pulseMs > 0) {
    out.set("payload/pulseMs", pulseMs);
  }
  if (feedbackMode == 0 || feedbackMode == 1) {
    out.set("payload/feedbackMode", feedbackMode);
  }
  if (feedbackThreshold > 0) {
    out.set("payload/feedbackThreshold", feedbackThreshold);
  }

  String msg;
  out.toString(msg, false);
  mesh.sendSingle(device->nodeId, msg);
}

void pollControlIfDue() {
  if (!canEnqueue() || pendingControlDeviceId.length() > 0) {
    return;
  }

  unsigned long now = millis();
  for (size_t i = 0; i < deviceCount; ++i) {
    DeviceEntry &device = devices[i];
    if (!device.active || device.nodeId == 0) {
      continue;
    }
    if (now - device.lastControlPollMs < FIREBASE_CONTROL_POLL_MS) {
      continue;
    }
    device.lastControlPollMs = now;
    pendingControlDeviceId = device.deviceId;
    Database.get(aClient, getDeviceControlPath(device.deviceId), controlResult);
    break;
  }
}

void handleFirebaseTasks() {
  firebaseInitIfReady();
  if (!firebaseInitialized) {
    return;
  }

  app.loop();
  processFirebaseResult(firebaseResult);
  processControlResult(controlResult);

  if (WiFi.status() != WL_CONNECTED) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  for (size_t i = 0; i < deviceCount; ++i) {
    if (devices[i].active && !devices[i].infoSent) {
      publishDeviceInfo(&devices[i]);
    }
  }

  pollControlIfDue();
}

void updateWifiIndicator() {
  bool isConnected = WiFi.status() == WL_CONNECTED;
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}

void receivedCallback(uint32_t from, String &msg) {
  FirebaseJson json(msg);
  String type;
  if (!getJsonString(json, "type", type)) {
    return;
  }

  if (type == "bridge_announce") {
    return;
  }

  String deviceId;
  if (!getJsonString(json, "deviceId", deviceId)) {
    return;
  }

  DeviceEntry *device = getOrCreateDevice(deviceId, from);
  if (!device) {
    return;
  }

  if (type == "info") {
    String name;
    String location;
    String firmware;
    if (getJsonString(json, "payload/name", name)) {
      device->name = name;
    }
    if (getJsonString(json, "payload/location", location)) {
      device->location = location;
    }
    if (getJsonString(json, "payload/firmware", firmware)) {
      device->firmware = firmware;
    }
    device->infoSent = false;
    publishDeviceInfo(device);
    return;
  }

  if (type == "status") {
    String ledState;
    if (!getJsonString(json, "payload/ledState", ledState)) {
      return;
    }
    device->lastLedState = ledState;
    publishDeviceStatusIfDue(device, ledState);
    return;
  }

  if (type == "blink_event") {
    createBlinkHistoryEntry(device);
    return;
  }
}

void announceBridgeIfDue() {
  unsigned long now = millis();
  if (now - lastAnnounceMs < BRIDGE_ANNOUNCE_INTERVAL_MS) {
    return;
  }
  lastAnnounceMs = now;
  FirebaseJson json;
  json.set("type", "bridge_announce");
  String msg;
  json.toString(msg, false);
  mesh.sendBroadcast(msg);
}

void setupMesh() {
  mesh.setDebugMsgTypes(ERROR | STARTUP | CONNECTION);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.stationManual(STATION_SSID, STATION_PASSWORD);
  mesh.setRoot(true);
  mesh.setContainsRoot(true);
  mesh.onReceive(&receivedCallback);
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  pinMode(WIFI_LED_PIN, OUTPUT);
  digitalWrite(WIFI_LED_PIN, WIFI_LED_OFF_LEVEL);
  setupMesh();
}

void loop() {
  mesh.update();
  updateWifiIndicator();
  announceBridgeIfDue();
  handleFirebaseTasks();
}
