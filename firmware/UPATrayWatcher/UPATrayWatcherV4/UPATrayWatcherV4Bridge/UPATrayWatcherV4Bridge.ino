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

static uint8_t detectRouterChannel() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(STATION_SSID, STATION_PASSWORD);
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    attempts++;
  }
  uint8_t ch = WiFi.channel();
  if (ch == 0) ch = MESH_CHANNEL;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  delay(100);
  Serial.printf("[BRIDGE] Router channel: %u\n", ch);
  return ch;
}

void authHandler(AsyncResult &r) {
  auth_debug_print(r);
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f) {
    sec = 0x3afff4417f;
  }

  if (nano > 0x3b9ac9ff) {
    nano = 0x3b9ac9ff;
  }

  time_t now = static_cast<time_t>(sec);
  struct tm ts = *localtime(&now);
  char buf[80];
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

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}

DeviceAlarmState *getOrCreateDeviceAlarmState(const String &deviceId) {
  for (size_t i = 0; i < deviceAlarmStateCount; i++) {
    if (deviceAlarmStates[i].deviceId == deviceId) {
      return &deviceAlarmStates[i];
    }
  }

  if (deviceAlarmStateCount >= FIREBASE_ASYNC_QUEUE_LIMIT) {
    return nullptr;
  }

  DeviceAlarmState &nextState = deviceAlarmStates[deviceAlarmStateCount++];
  nextState.deviceId = deviceId;
  nextState.lastAlarm = 0;
  return &nextState;
}

void createAlarmHistoryEntry(const String &deviceId, uint8_t alarmValue, int64_t slot1Timer, int64_t slot2Timer, float temperature, float humidity) {
  if (!canEnqueue()) {
    return;
  }

  int wifiRssi = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000UL;

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(deviceId)));
  doc.add("al", Values::Value(Values::IntegerValue(static_cast<int64_t>(alarmValue))));
  doc.add("s1t", Values::Value(Values::IntegerValue(slot1Timer)));
  doc.add("s2t", Values::Value(Values::IntegerValue(slot2Timer)));
  doc.add("eventAt", Values::Value(Values::TimestampValue(getFirestoreTimestamp())));
  doc.add("wifiRSSI", Values::Value(Values::IntegerValue(static_cast<int64_t>(wifiRssi))));
  doc.add("uptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(uptimeSeconds))));

  if (!isnan(temperature) && !isinf(temperature)) {
    doc.add("t", Values::Value(Values::DoubleValue(static_cast<double>(temperature))));
  }

  if (!isnan(humidity) && !isinf(humidity)) {
    doc.add("h", Values::Value(Values::DoubleValue(static_cast<double>(humidity))));
  }

  String docPath = String("projects/tray-watcher/history/") + createRequestId();
  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, DocumentMask(), doc, fbResult);
}

void processResult(AsyncResult &r) {
  if (!r.isResult()) return;
  if (r.isError()) {
    Serial.printf("FB ERR %s: %s\n", r.uid().c_str(), r.error().message().c_str());
  }
}

bool canEnqueue() {
  return fbInitialized && app.ready() && WiFi.status() == WL_CONNECTED && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
}

void initFirebase() {
  if (fbInitialized) return;
  if (WiFi.status() != WL_CONNECTED) return;

  Serial.println("FB init...");
  set_ssl_client_insecure_and_buffer(ssl_client);
  initializeApp(aClient, app, getAuth(userAuth), authHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  app.getApp<Firestore::Documents>(Docs);
  Database.url(FIREBASE_DATABASE_URL);
  fbInitialized = true;
  Serial.println("FB init OK");
}

void handleReceive(uint32_t from, const String &msg) {
  Serial.printf("MESH_RX from %u (%uB): %s\n", from, msg.length(), msg.c_str());

  if (!canEnqueue()) {
    Serial.printf("FB skip: init=%d ready=%d wifi=%s q=%u\n",
                  fbInitialized, app.ready(),
                  WiFi.status() == WL_CONNECTED ? "OK" : "WAIT",
                  aClient.taskCount());
    return;
  }

  String json = msg.substring(0, msg.length() - 1);
  json += ",\"ts\":{\".sv\":\"timestamp\"}";
  json += "}";

  String deviceId = String(from);
  FirebaseJson fJson(msg);
  FirebaseJsonData fData;
  if (fJson.get(fData, "did") && fData.success) {
    String did = fData.to<String>();
    if (did.length() > 0) deviceId = did;
  }

  int alarmValue = 0;
  int64_t slot1Timer = 0;
  int64_t slot2Timer = 0;
  float temperature = NAN;
  float humidity = NAN;

  if (fJson.get(fData, "al") && fData.success) {
    alarmValue = fData.to<int>();
  }

  if (fJson.get(fData, "s1t") && fData.success) {
    slot1Timer = fData.to<int64_t>();
  }

  if (fJson.get(fData, "s2t") && fData.success) {
    slot2Timer = fData.to<int64_t>();
  }

  if (fJson.get(fData, "t") && fData.success) {
    temperature = fData.to<float>();
  }

  if (fJson.get(fData, "h") && fData.success) {
    humidity = fData.to<float>();
  }

  DeviceAlarmState *alarmState = getOrCreateDeviceAlarmState(deviceId);
  if (alarmState != nullptr && alarmValue > 0 && alarmState->lastAlarm != static_cast<uint8_t>(alarmValue)) {
    createAlarmHistoryEntry(deviceId, static_cast<uint8_t>(alarmValue), slot1Timer, slot2Timer, temperature, humidity);
  }

  if (alarmState != nullptr) {
    alarmState->lastAlarm = static_cast<uint8_t>(alarmValue);
  }

  String path = String("/projects/UPATrayWatcher/devices/") + deviceId + "/status";
  Database.set<object_t>(aClient, path, object_t(json), fbResult);
  Serial.printf("FB set %s OK\n", path.c_str());
}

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
