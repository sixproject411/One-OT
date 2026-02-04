#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define FIREBASE_ASYNC_QUEUE_LIMIT 13

#include <FirebaseClient.h>
#include <FirebaseJson.h>
#include <UPAWiFiConnectionManager.h>
#include <UPAMesh.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "ExampleFunctions.h"
#include "esp_heap_caps.h"
#include <time.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "gateway-1"
#define TARGET_DEVICE_ID "device-1"
#define TARGET_DEVICE_NAME "Cooler Monitor A1"
#define TARGET_DEVICE_LOCATION "Cooler Room"
#define TARGET_DEVICE_FIRMWARE "1.0.0"

#define API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight"

#define RELAY_PULSE_MAX_MS 5000
#define FEEDBACK_MODE_DIGITAL 0
#define FEEDBACK_MODE_ANALOG 1
#define FEEDBACK_THRESHOLD_MAX 4095

#define FIREBASE_CONTROL_POLL_MS 1000
#define FIREBASE_CONTROL_RESET_MS 10000

#define SERIAL_BAUD 115200

#define WIFI_LED_PIN 2
#define WIFI_LED_ON_LEVEL HIGH
#define WIFI_LED_OFF_LEVEL LOW

#define PORTAL_BUTTON_PIN 16
#define PORTAL_ISR_DEBOUNCE_MS 250

#define WIFI_AP_NAME "UPA-CoolerMonitor:gateway-1"
#define WIFI_AP_PASSWORD ""

UPAMesh mesh(Role::Gateway, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

UPAWiFiConnectionManager wifiManager;
UPAWiFiConnectionManager::Config wifiConfig;

SSL_CLIENT ssl_client;
using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);

UserAuth user_auth(API_KEY, USER_EMAIL, USER_PASSWORD, 3000);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult firebaseResult;
AsyncResult controlResult;

bool firebaseInitialized = false;
bool infoSent = false;
bool timeReady = false;
unsigned long lastControlPollMs = 0;
String lastLedState = "";
int lastControlState = 0;
unsigned long lastControlTriggerMs = 0;

uint32_t targetNodeId = 0;

volatile bool portalRequested = false;
volatile unsigned long lastPortalIsrMs = 0;
bool isPortalMode = false;

String serialInputBuffer = "";
volatile bool shouldReportMem = false;
volatile bool memReportLoopPrinted = false;

void IRAM_ATTR onPortalButtonIsr() {
  unsigned long now = millis();
  if (now - lastPortalIsrMs < PORTAL_ISR_DEBOUNCE_MS) {
    return;
  }
  lastPortalIsrMs = now;
  portalRequested = true;
}

void initHardware() {
  pinMode(WIFI_LED_PIN, OUTPUT);
  pinMode(PORTAL_BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PORTAL_BUTTON_PIN), onPortalButtonIsr, FALLING);
  digitalWrite(WIFI_LED_PIN, WIFI_LED_OFF_LEVEL);
}

void updateWifiIndicator() {
  bool isConnected = wifiManager.isWiFiConnected() && wifiManager.isInternetConnected();
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}

String getDeviceBasePath(const String& deviceId) {
  return String("/projects/UPACoolerMonitor/devices/") + deviceId;
}

String getDeviceStatusPath(const String& deviceId) {
  return getDeviceBasePath(deviceId) + "/status";
}

String getDeviceInfoPath(const String& deviceId) {
  return getDeviceBasePath(deviceId) + "/info";
}

String getDeviceControlPath(const String& deviceId) {
  return getDeviceBasePath(deviceId) + "/control";
}

String getDeviceControlStatePath(const String& deviceId) {
  return getDeviceControlPath(deviceId) + "/state";
}

void setupWiFiManager() {
  wifiConfig.apName = WIFI_AP_NAME;
  wifiConfig.apPassword = WIFI_AP_PASSWORD;
  wifiConfig.internetCheckIntervalMs = 5000;
  wifiConfig.maxDisconnectMsBeforePortal = 60000;
  wifiConfig.portalTimeoutAction = PORTAL_RETRY_ONLY;
  wifiConfig.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  wifiConfig.offlineTimeoutAction = OFFLINE_RETRY_ONLY;

  wifiManager.onWiFiConnect([]() { Serial.println("WiFi connected"); });
  wifiManager.onWiFiDisconnect([]() { Serial.println("WiFi disconnected"); });
  wifiManager.onInternetAvailable([]() { Serial.println("Internet available"); });
  wifiManager.onInternetLost([]() { Serial.println("Internet lost"); });
  wifiManager.onConfigModeStart([](String ssid) {
    isPortalMode = true;
    Serial.println(String("Config portal: ") + ssid);
  });
  wifiManager.onConfigModeEnd([]() {
    isPortalMode = false;
    Serial.println("Config portal closed");
  });
  wifiManager.onConfigModeStartFailed([]() {
    isPortalMode = false;
    Serial.println("Config portal start failed");
  });
  wifiManager.onConfigModeTimeout([]() {
    isPortalMode = false;
    Serial.println("Config portal timeout");
  });

  wifiManager.begin(wifiConfig);
}

void runWiFiManager() {
  wifiManager.loop();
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
  return app.ready() && wifiManager.isWiFiConnected() && wifiManager.isInternetConnected() && aClient.taskCount() < FIREBASE_ASYNC_QUEUE_LIMIT;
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

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) {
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

void publishDeviceInfoOnce() {
  if (infoSent || !canEnqueue()) {
    return;
  }

  JsonWriter writer;
  object_t obj1, obj2, obj3, payload;
  writer.create(obj1, "name", TARGET_DEVICE_NAME);
  writer.create(obj2, "location", TARGET_DEVICE_LOCATION);
  writer.create(obj3, "firmware", TARGET_DEVICE_FIRMWARE);
  writer.join(payload, 3, obj1, obj2, obj3);

  Database.set<object_t>(aClient, getDeviceInfoPath(TARGET_DEVICE_ID), payload, firebaseResult);
  infoSent = true;
}

void publishDeviceStatus(const String& deviceId, const String& ledState) {
  if (deviceId != TARGET_DEVICE_ID) {
    return;
  }

  if (!canEnqueue()) {
    return;
  }

  uint64_t timestamp = getEpochMillis();

  JsonWriter writer;
  object_t obj1, obj2, payload;
  writer.create(obj1, "ledState", ledState);
  writer.create(obj2, "timestamp", number_t(timestamp));
  writer.join(payload, 2, obj1, obj2);

  Database.set<object_t>(aClient, getDeviceStatusPath(deviceId), payload, firebaseResult);
}

void processControlResult(AsyncResult &aResult) {
  if (!aResult.available()) {
    return;
  }

  String payload = aResult.c_str();
  payload.trim();
  if (payload.length() == 0 || payload == "null") {
    return;
  }

  FirebaseJson json(payload);
  FirebaseJsonData data;
  bool shouldSend = false;
  bool hasState = false;
  int state = 0;
  JsonDocument controlData;

  if (json.get(data, "state") && data.success) {
    state = data.to<int>();
    hasState = true;
    controlData["state"] = state;
    shouldSend = true;
  }

  if (json.get(data, "pulseMs") && data.success) {
    int value = data.to<int>();
    if (value > 0) {
      uint16_t nextPulseMs = value > RELAY_PULSE_MAX_MS
                               ? RELAY_PULSE_MAX_MS
                               : static_cast<uint16_t>(value);
      controlData["pulseMs"] = nextPulseMs;
      shouldSend = true;
    }
  }

  if (json.get(data, "feedbackMode") && data.success) {
    int value = data.to<int>();
    if (value == FEEDBACK_MODE_DIGITAL || value == FEEDBACK_MODE_ANALOG) {
      controlData["feedbackMode"] = static_cast<uint8_t>(value);
      shouldSend = true;
    }
  }

  if (json.get(data, "feedbackThreshold") && data.success) {
    int value = data.to<int>();
    if (value > 0) {
      uint16_t nextThreshold = value > FEEDBACK_THRESHOLD_MAX
                                 ? FEEDBACK_THRESHOLD_MAX
                                 : static_cast<uint16_t>(value);
      controlData["feedbackThreshold"] = nextThreshold;
      shouldSend = true;
    }
  }

  if (shouldSend && targetNodeId != 0) {
    mesh.send(targetNodeId, MsgType::Control, controlData);
  }

  if (hasState) {
    unsigned long now = millis();
    if (state == 1) {
      if (lastControlState != 1 && targetNodeId != 0) {
        lastControlTriggerMs = now;
        Database.set<int>(aClient, getDeviceControlStatePath(TARGET_DEVICE_ID), 0, firebaseResult);
        lastControlState = 1;
      } else if (lastControlTriggerMs > 0 && now - lastControlTriggerMs >= FIREBASE_CONTROL_RESET_MS) {
        Database.set<int>(aClient, getDeviceControlStatePath(TARGET_DEVICE_ID), 0, firebaseResult);
        lastControlTriggerMs = 0;
      }
    } else {
      lastControlTriggerMs = 0;
      lastControlState = state;
    }
  }
}

void pollControlIfDue() {
  if (!canEnqueue()) {
    return;
  }

  if (millis() - lastControlPollMs < FIREBASE_CONTROL_POLL_MS) {
    return;
  }

  lastControlPollMs = millis();
  Database.get(aClient, getDeviceControlPath(TARGET_DEVICE_ID), controlResult);
}

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}

void createBlinkHistoryEntry(const String& deviceId) {
  if (deviceId != TARGET_DEVICE_ID) {
    return;
  }

  if (!canEnqueue()) {
    return;
  }

  int wifiRssi = wifiManager.isWiFiConnected() ? wifiManager.getRSSI() : 0;
  uint32_t uptimeSeconds = millis() / 1000;

  Values::StringValue deviceIdValue(deviceId);
  Values::StringValue ledStateValue("blink");
  Values::StringValue locationValue(TARGET_DEVICE_LOCATION);
  Values::StringValue firmwareValue(TARGET_DEVICE_FIRMWARE);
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

void logBlinkHistoryIfNeeded(const String& deviceId, const String& currentState) {
  if (currentState == "blink" && lastLedState != "blink") {
    createBlinkHistoryEntry(deviceId);
  }
  lastLedState = currentState;
}

void handleFirebaseTasks() {
  firebaseInitIfReady();
  if (!firebaseInitialized) {
    return;
  }

  app.loop();
  processFirebaseResult(firebaseResult);
  processControlResult(controlResult);

  if (!wifiManager.isWiFiConnected() || !wifiManager.isInternetConnected()) {
    aClient.stopAsync(true);
    return;
  }

  if (!app.ready()) {
    return;
  }

  publishDeviceInfoOnce();
  pollControlIfDue();
}

void handleStatusMessage(const JsonDocument& doc) {
  String deviceId = doc["deviceId"] | "";
  if (deviceId != TARGET_DEVICE_ID) {
    return;
  }

  uint32_t nodeId = doc["nodeId"] | 0;
  if (nodeId != 0) {
    targetNodeId = nodeId;
  }

  JsonVariant data = doc["data"];
  String ledState = data["ledState"] | "";
  if (ledState.length() == 0) {
    return;
  }

  publishDeviceStatus(deviceId, ledState);
  logBlinkHistoryIfNeeded(deviceId, ledState);
  if (!infoSent) {
    publishDeviceInfoOnce();
  }
}

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
  if (type == MsgType::Status) {
    handleStatusMessage(doc);
  }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
  if (status == DeliveryStatus::Delivered) {
    Serial.printf("[OK] msg %u -> %u\n", msgId, targetNode);
  } else if (status == DeliveryStatus::Failed) {
    Serial.printf("[FAIL] msg %u -> %u\n", msgId, targetNode);
  }
}

void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u repeaters=%u\n", mesh.nodeId(), mesh.nodeCount(), mesh.getRepeaterCount());
}

void handleSerialInput() {
  while (Serial.available() > 0) {
    char ch = (char)Serial.read();
    if (ch == '\n') {
      String command = serialInputBuffer;
      command.trim();
      serialInputBuffer = "";
      if (command.length() == 0) {
        continue;
      }
      if (command == "MEMSIZE") {
        shouldReportMem = true;
        memReportLoopPrinted = false;
      }
      if (command == "STATUS") {
        printStatus();
      }
      if (command == "PORTAL") {
        portalRequested = true;
      }
      if (command == "HELP") {
        printHelp();
      }
    } else if (ch != '\r') {
      serialInputBuffer += ch;
    }
  }
}

void printMemStatus(const char *tag) {
  UBaseType_t watermark = uxTaskGetStackHighWaterMark(NULL);
  size_t stackBytes = watermark * sizeof(StackType_t);
  uint32_t freeHeap = esp_get_free_heap_size();
  uint32_t largestBlock = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);

  Serial.print(F("MEMORY STATUS ("));
  Serial.print(tag);
  Serial.println(F("):"));
  Serial.print(F("  CORE                  : "));
  Serial.println(xPortGetCoreID());
  Serial.print(F("  STACK FREE            : "));
  Serial.print(watermark);
  Serial.print(F(" words ("));
  Serial.print(stackBytes);
  Serial.println(F(" bytes)"));
  Serial.print(F("  HEAP FREE             : "));
  Serial.print(freeHeap);
  Serial.println(F(" bytes"));
  Serial.print(F("  HEAP LARGEST BLOCK    : "));
  Serial.print(largestBlock);
  Serial.println(F(" bytes"));
}

void printStatus() {
  Serial.println(F("STATUS:"));
  Serial.print(F("  WIFI CONNECTED        : "));
  Serial.println(wifiManager.isWiFiConnected() ? F("YES") : F("NO"));
  Serial.print(F("  INTERNET CONNECTED    : "));
  Serial.println(wifiManager.isInternetConnected() ? F("YES") : F("NO"));
  Serial.print(F("  MESH NODES            : "));
  Serial.println(mesh.nodeCount());
  Serial.print(F("  TARGET NODE ID        : "));
  Serial.println(targetNodeId);
  Serial.print(F("  LAST LED STATE        : "));
  Serial.println(lastLedState);
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  STATUS   : show gateway status"));
  Serial.println(F("  MEMSIZE  : show stack/heap status for Loop task"));
  Serial.println(F("  PORTAL   : start wifi portal"));
  Serial.println(F("  HELP     : show this list"));
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  initHardware();
  setupWiFiManager();

  ReliabilityConfig config;
  config.maxRetries = 3;
  config.adaptiveTimeout = true;
  config.baseTimeoutPerHopMs = 150;
  config.enableHeartbeat = true;
  config.heartbeatIntervalMs = 30000;
  mesh.setConfig(config);

  mesh.onReceive(onReceive);
  mesh.onDelivery(onDelivery);
  mesh.onChangedConnections(onChangedConnections);

  mesh.begin();
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void loop() {
  if (portalRequested) {
    portalRequested = false;
    isPortalMode = true;
    wifiManager.startConfigPortal();
  }

  if (isPortalMode) {
    runWiFiManager();
    return;
  }

  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
  }

  runWiFiManager();
  updateWifiIndicator();
  mesh.loop();
  handleFirebaseTasks();
}
