#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define ENABLE_FIRESTORE_QUERY
#define FIREBASE_ASYNC_QUEUE_LIMIT 50

#include <FirebaseClient.h>
#include <UPAWiFiConnectionManager.h>
#include "ExampleFunctions.h"

#define API_KEY "AIzaSyAW9KbhpZXz5A7Vha7PA8IcHo9m58jfMgc"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-testing-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight-testing"

UPAWiFiConnectionManager wifiManager;
UPAWiFiConnectionManager::Config wifiConfig;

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

bool canEnqueue() {
  return app.ready() && wifiManager.isWiFiConnected() && wifiManager.isInternetConnected() && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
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
  if (!canEnqueue())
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
  if (!canEnqueue())
    return;

  StructuredQuery query;
  query.from(CollectionSelector("history", false));
  query.orderBy(Order(FieldReference("createdAt"), FilterSort::DESCENDING));
  query.limit(1);

  QueryOptions options;
  options.structuredQuery(query);

  Docs.runQuery(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), "history", options, rtdbResult);
}

void firestoreList() {
  if (!canEnqueue())
    return;

  ListDocumentsOptions listOptions;
  listOptions.pageSize(10).showMissing(false);

  Docs.list(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), "history", listOptions, rtdbResult);
}

void firestoreGetId(const String &docId) {
  if (!canEnqueue())
    return;

  if (docId.length() == 0)
    return;

  String docPath = String("history/") + docId;
  Docs.get(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, GetDocumentOptions(), rtdbResult);
}

void firestoreDeleteId(const String &docId) {
  if (!canEnqueue())
    return;

  if (docId.length() == 0)
    return;

  String docPath = String("history/") + docId;
  Docs.deleteDoc(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), docPath, Precondition(), rtdbResult);
}

bool parseOperator(const String &op, FieldFilterOperator::OPERATOR_TYPE &result) {
  if (op == "==") {
    result = FieldFilterOperator::EQUAL;
    return true;
  }
  if (op == "!=") {
    result = FieldFilterOperator::NOT_EQUAL;
    return true;
  }
  if (op == ">") {
    result = FieldFilterOperator::GREATER_THAN;
    return true;
  }
  if (op == ">=") {
    result = FieldFilterOperator::GREATER_THAN_OR_EQUAL;
    return true;
  }
  if (op == "<") {
    result = FieldFilterOperator::LESS_THAN;
    return true;
  }
  if (op == "<=") {
    result = FieldFilterOperator::LESS_THAN_OR_EQUAL;
    return true;
  }
  return false;
}

bool parseValue(const String &input, Values::Value &result) {
  String trimmed = input;
  trimmed.trim();
  if (trimmed.length() == 0)
    return false;

  String lower = trimmed;
  lower.toLowerCase();
  if (lower == "true") {
    result = Values::Value(Values::BooleanValue(true));
    return true;
  }
  if (lower == "false") {
    result = Values::Value(Values::BooleanValue(false));
    return true;
  }

  char *endInt = nullptr;
  long long intVal = strtoll(trimmed.c_str(), &endInt, 10);
  if (endInt && *endInt == '\0') {
    result = Values::Value(Values::IntegerValue(intVal));
    return true;
  }

  char *endFloat = nullptr;
  double doubleVal = strtod(trimmed.c_str(), &endFloat);
  if (endFloat && *endFloat == '\0') {
    result = Values::Value(Values::DoubleValue(number_t(doubleVal, 6)));
    return true;
  }

  result = Values::Value(Values::StringValue(trimmed));
  return true;
}

void firestoreQuery(const String &field, const String &op, const String &value) {
  if (!canEnqueue())
    return;

  FieldFilterOperator::OPERATOR_TYPE opType;
  if (!parseOperator(op, opType))
    return;

  Values::Value val;
  if (!parseValue(value, val))
    return;

  StructuredQuery query;
  query.from(CollectionSelector("history", false));

  FieldFilter fieldFilter;
  fieldFilter.field(FieldReference(field)).op(opType).value(val);
  Filter filter(fieldFilter);
  query.where(filter);
  query.orderBy(Order(FieldReference("createdAt"), FilterSort::DESCENDING));
  query.limit(10);

  QueryOptions options;
  options.structuredQuery(query);

  Docs.runQuery(aClient, Firestore::Parent(FIREBASE_PROJECT_ID), "history", options, rtdbResult);
}

void printHelp() {
  Serial.println("HELP");
  Serial.println("FIRESTORE_SEND");
  Serial.println("FIRESTORE_GET_LAST");
  Serial.println("FIRESTORE_LIST");
  Serial.println("FIRESTORE_GET_ID <docId>");
  Serial.println("FIRESTORE_DELETE_ID <docId>");
  Serial.println("FIRESTORE_QUERY <field> <op> <value>");
  Serial.println("Example: FIRESTORE_GET_ID abc123");
  Serial.println("Example: FIRESTORE_QUERY intValue >= 100");
}

void handleCommand(const String &commandLine) {
  String line = commandLine;
  line.trim();
  if (line.length() == 0)
    return;

  if (line.equalsIgnoreCase("HELP")) {
    printHelp();
    return;
  }
  if (line.equalsIgnoreCase("FIRESTORE_SEND")) {
    firestoreSend();
    return;
  }
  if (line.equalsIgnoreCase("FIRESTORE_GET_LAST")) {
    firestoreGetLast();
    return;
  }
  if (line.equalsIgnoreCase("FIRESTORE_LIST")) {
    firestoreList();
    return;
  }
  if (line.startsWith("FIRESTORE_GET_ID")) {
    String arg = line.substring(String("FIRESTORE_GET_ID").length());
    arg.trim();
    firestoreGetId(arg);
    return;
  }
  if (line.startsWith("FIRESTORE_DELETE_ID")) {
    String arg = line.substring(String("FIRESTORE_DELETE_ID").length());
    arg.trim();
    firestoreDeleteId(arg);
    return;
  }
  if (line.startsWith("FIRESTORE_QUERY")) {
    String rest = line.substring(String("FIRESTORE_QUERY").length());
    rest.trim();
    int firstSpace = rest.indexOf(' ');
    if (firstSpace < 0)
      return;
    int secondSpace = rest.indexOf(' ', firstSpace + 1);
    if (secondSpace < 0)
      return;
    String field = rest.substring(0, firstSpace);
    String op = rest.substring(firstSpace + 1, secondSpace);
    String value = rest.substring(secondSpace + 1);
    value.trim();
    firestoreQuery(field, op, value);
    return;
  }
}

void handleSerial() {
  while (Serial.available() > 0) {
    char c = static_cast<char>(Serial.read());
    if (c == '\n' || c == '\r') {
      if (serialBuffer.length() == 0)
        continue;
      String command = serialBuffer;
      serialBuffer = "";
      handleCommand(command);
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
  wifiConfig.portalTimeoutAction = PORTAL_RETRY_ONLY;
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

    Database.set<String>(aClient, "/examples/UPAFirebaseUsage/string", stringValue, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<int>(aClient, "/examples/UPAFirebaseUsage/int", intValue, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<bool>(aClient, "/examples/UPAFirebaseUsage/bool", boolValue, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<number_t>(aClient, "/examples/UPAFirebaseUsage/float", number_t(floatValue, 2), rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<number_t>(aClient, "/examples/UPAFirebaseUsage/double", number_t(doubleValue, 3), rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.set<object_t>(aClient, "/examples/UPAFirebaseUsage/json", json, rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/UPAFirebaseUsage/string", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/UPAFirebaseUsage/int", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/UPAFirebaseUsage/bool", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/UPAFirebaseUsage/float", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/UPAFirebaseUsage/double", rtdbResult);
    if (aClient.taskCount() >= FIREBASE_ASYNC_QUEUE_LIMIT)
      return;

    Database.get(aClient, "/examples/UPAFirebaseUsage/json", rtdbResult);
  }
}
