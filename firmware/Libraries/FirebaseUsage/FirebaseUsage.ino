#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define ENABLE_FIRESTORE_QUERY
#define FIREBASE_ASYNC_QUEUE_LIMIT 20

#include <FirebaseClient.h>
#include <WiFiConnectionManager.h>
#include "ExampleFunctions.h"

#define API_KEY "AIzaSyAW9KbhpZXz5A7Vha7PA8IcHo9m58jfMgc"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-testing-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight-testing"

WiFiConnectionManager wifiManager;
WiFiConnectionManager::Config wifiConfig;

SSL_CLIENT ssl_client;

using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);

UserAuth user_auth(API_KEY, USER_EMAIL, USER_PASSWORD, 3000);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult rtdbResult;

bool firebaseInitialized = false;
unsigned long lastRunMs = 0;
const unsigned long intervalMs = 5000;
String serialBuffer;

void processData(AsyncResult &aResult) {
  if (!aResult.isResult())
    return;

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

  if (showQueue)
    Serial.printf("Queue: %u\n", static_cast<unsigned>(aClient.taskCount()));
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f)
    sec = 0x3afff4417f;

  if (nano > 0x3b9ac9ff)
    nano = 0x3b9ac9ff;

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

void firestoreSend() {
  if (!app.ready())
    return;

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected())
    return;

  if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
    return;

  int intValue = random(0, 100000);
  bool boolValue = random(0, 2) == 1;
  float floatValue = static_cast<float>(random(0, 100000)) / 100.0f;
  double doubleValue = static_cast<double>(random(0, 1000000)) / 1000.0;
  String stringValue = String("value-") + String(random(0, 100000));

  Values::StringValue strV(stringValue);
  Values::IntegerValue intV(intValue);
  Values::BooleanValue boolV(boolValue);
  Values::DoubleValue floatV(number_t(floatValue, 2));
  Values::DoubleValue doubleV(number_t(doubleValue, 3));

  Values::MapValue mapV("int", Values::IntegerValue(intValue));
  mapV.add("string", Values::StringValue(stringValue));

  Values::TimestampValue tsV(getTimestampString(get_ntp_time(), 0));

  Document<Values::Value> doc("stringValue", Values::Value(strV));
  doc.add("intValue", Values::Value(intV));
  doc.add("boolValue", Values::Value(boolV));
  doc.add("floatValue", Values::Value(floatV));
  doc.add("doubleValue", Values::Value(doubleV));
  doc.add("json", Values::Value(mapV));
  doc.add("createdAt", Values::Value(tsV));

  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), "history", DocumentMask(), doc, rtdbResult);
}

void firestoreGetLast() {
  if (!app.ready())
    return;

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected())
    return;

  if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
    return;

  StructuredQuery query;
  query.from(CollectionSelector("history"));
  query.orderBy(Order(FieldReference("createdAt"), FilterSort::DESCENDING));
  query.limit(1);

  QueryOptions options;
  options.structuredQuery(query);

  Docs.runQuery(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), "history", options, rtdbResult);
}

void handleSerial() {
  while (Serial.available() > 0) {
    char c = static_cast<char>(Serial.read());
    if (c == '\n' || c == '\r') {
      if (serialBuffer.length() == 0)
        continue;
      String command = serialBuffer;
      serialBuffer = "";
      command.trim();
      if (command.length() == 0)
        continue;
      if (command.equalsIgnoreCase("FIRESTORE_SEND"))
        firestoreSend();
      else if (command.equalsIgnoreCase("FIRESTORE_GET_LAST"))
        firestoreGetLast();
    } else {
      serialBuffer += c;
    }
  }
}

void setup() {
  Serial.begin(115200);

  wifiConfig.apName = "OT-UPA-Insight-Setup";
  wifiConfig.apPassword = "";
  wifiConfig.internetCheckIntervalMs = 5000;
  wifiConfig.maxDisconnectMsBeforePortal = 60000;
  wifiConfig.portalTimeoutAction = PORTAL_CLOSE_AND_RETRY;
  wifiConfig.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  wifiConfig.offlineTimeoutAction = OFFLINE_RETRY_ONLY;

  wifiManager.onWiFiConnect([]() {
    Serial.println("WiFi connected");
  });
  wifiManager.onWiFiDisconnect([]() {
    Serial.println("WiFi disconnected");
  });
  wifiManager.onInternetAvailable([]() {
    Serial.println("Internet available");
  });
  wifiManager.onInternetLost([]() {
    Serial.println("Internet lost");
  });
  wifiManager.onConfigModeStart([](String ssid) {
    Serial.println(String("Config portal: ") + ssid);
  });
  wifiManager.onConfigModeEnd([]() {
    Serial.println("Config portal closed");
  });

  wifiManager.begin(wifiConfig);
}

void loop() {
  wifiManager.loop();

  if (!firebaseInitialized) {
    if (wifiManager.isWiFiConnected() && wifiManager.isInternetConnected()) {
      set_ssl_client_insecure_and_buffer(ssl_client);
      initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");
      app.getApp<RealtimeDatabase>(Database);
      app.getApp<Firestore::Documents>(Docs);
      Database.url(DATABASE_URL);
      firebaseInitialized = true;
    }
    return;
  }

  app.loop();
  processData(rtdbResult);
  handleSerial();

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) {
    aClient.stopAsync(true);
    return;
  }

  if (app.ready() && millis() - lastRunMs >= intervalMs) {
    lastRunMs = millis();

    int intValue = random(0, 100000);
    bool boolValue = random(0, 2) == 1;
    float floatValue = static_cast<float>(random(0, 100000)) / 100.0f;
    double doubleValue = static_cast<double>(random(0, 1000000)) / 1000.0;
    String stringValue = String("value-") + String(random(0, 100000));

    JsonWriter writer;
    object_t json, obj1, obj2;
    writer.create(obj1, "int", intValue);
    writer.create(obj2, "string", stringValue);
    writer.join(json, 2, obj1, obj2);

    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<String>(aClient, "/examples/FirebaseUsage/string", stringValue, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<int>(aClient, "/examples/FirebaseUsage/int", intValue, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<bool>(aClient, "/examples/FirebaseUsage/bool", boolValue, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<number_t>(aClient, "/examples/FirebaseUsage/float", number_t(floatValue, 2), rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<number_t>(aClient, "/examples/FirebaseUsage/double", number_t(doubleValue, 3), rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<object_t>(aClient, "/examples/FirebaseUsage/json", json, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/FirebaseUsage/string", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/FirebaseUsage/int", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/FirebaseUsage/bool", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/FirebaseUsage/float", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/FirebaseUsage/double", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/FirebaseUsage/json", rtdbResult);
  }
}
