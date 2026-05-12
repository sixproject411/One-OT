#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define _TASK_THREAD_SAFE 1

#include <UPAMesh.h>
#include <FirebaseClient.h>
#include <WiFiClientSecure.h>
#include <WiFi.h>
#include "Config.h"

typedef WiFiClientSecure SSL_CLIENT;

static void setSsl(SSL_CLIENT &ssl) {
  ssl.setInsecure();
  ssl.setBufferSizes(4096, 1024);
}

UPAMesh mesh;

SSL_CLIENT ssl_client;
using FirebaseAsyncClient = AsyncClientClass;
FirebaseAsyncClient aClient(ssl_client);
UserAuth userAuth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
AsyncResult fbResult;

bool fbInitialized = false;

void authHandler(AsyncResult &r) {}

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

  setSsl(ssl_client);
  initializeApp(aClient, app, getAuth(userAuth), authHandler, "authTask");
  app.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);
  fbInitialized = true;
}

void handleReceive(uint32_t from, const String &msg) {
  if (!canEnqueue()) return;

  String json = msg.substring(0, msg.length() - 1);
  json += ",\"ts\":{\".sv\":\"timestamp\"}";
  json += "}";

  String path = String("/projects/UPATrayWatcher/devices/") + from + "/status";
  Database.set<object_t>(aClient, path, object_t(json), fbResult);
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  mesh.setStationConfig(STATION_SSID, STATION_PASSWORD);
  mesh.onReceive(handleReceive);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_BRIDGE, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);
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
}
