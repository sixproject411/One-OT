#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define FIREBASE_ASYNC_QUEUE_LIMIT 13

#include <FirebaseClient.h>
#include <FirebaseJson.h>
#include <UPAWiFiConnectionManager.h>
#include <UPAMesh.h>
#include <Preferences.h>
#include <WiFi.h>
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
AsyncClientClass aClient(ssl_client);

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
bool isProvisioningMode = false;

String serialInputBuffer = "";
volatile bool shouldReportMem = false;
volatile bool memReportLoopPrinted = false;

Preferences preferences;

String getStoredSsid() {
  return preferences.getString("ssid", "");
}

String getStoredPass() {
  return preferences.getString("pass", "");
}

void setProvisioningFlag(bool enabled) {
  preferences.putBool("prov", enabled);
}

uint8_t findRouterChannel(const String& ssid) {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(50);

  int16_t n = WiFi.scanNetworks(false, true);
  int bestRssi = -1000;
  uint8_t bestChannel = 0;
  for (int16_t i = 0; i < n; ++i) {
    if (WiFi.SSID(i) != ssid) {
      continue;
    }
    int rssi = WiFi.RSSI(i);
    if (rssi > bestRssi) {
      bestRssi = rssi;
      bestChannel = WiFi.channel(i);
    }
  }
  WiFi.scanDelete();

  return bestChannel == 0 ? MESH_CHANNEL : bestChannel;
}

void triggerProvisioningRestart() {
  setProvisioningFlag(true);
  ESP.restart();
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  preferences.begin("gw", false);
  isProvisioningMode = preferences.getBool("prov", false);
  initHardware();
  setupWiFiManager(isProvisioningMode);

  wifiManager.onCredentialsSaved([](const String& ssid, const String& pass) {
    if (ssid.length() == 0) {
      return;
    }
    preferences.putString("ssid", ssid);
    preferences.putString("pass", pass);
    setProvisioningFlag(false);
    ESP.restart();
  });

  if (isProvisioningMode) {
    return;
  }

  String ssid = getStoredSsid();
  String pass = getStoredPass();
  if (ssid.length() == 0) {
    triggerProvisioningRestart();
    return;
  }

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

  mesh.setChannel(findRouterChannel(ssid));
  mesh.begin();
  mesh.stationManual(ssid.c_str(), pass.c_str(), 0);
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void loop() {
  if (portalRequested) {
    portalRequested = false;
    triggerProvisioningRestart();
  }

  if (isProvisioningMode) {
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
