#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define _TASK_THREAD_SAFE 1

#include <WiFi.h>
#include <FirebaseJson.h>
#include <UPAMesh.h>
#include "ExampleFunctions.h"
#include "Config.h"

UPAMesh mesh;

SSL_CLIENT ssl_client;
using FirebaseAsyncClient = AsyncClientClass;
FirebaseAsyncClient aClient(ssl_client);
UserAuth userAuth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
AsyncResult fbResult;

bool fbInitialized = false;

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
