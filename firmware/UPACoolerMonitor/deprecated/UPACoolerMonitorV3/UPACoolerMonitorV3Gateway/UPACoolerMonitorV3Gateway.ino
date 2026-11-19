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
#define MESH_CHANNEL 1

#define DEVICE_ID "gateway-1"
#define TARGET_DEVICE_ID "device-1"
#define TARGET_DEVICE_NAME "Cooler Monitor A1"
#define TARGET_DEVICE_LOCATION "Cooler Room"
#define TARGET_DEVICE_FIRMWARE "1.0.0"

<<<<<<< HEAD
#define API_KEY "AIzaSyCVZ8CKL4BwupFpdoSVVGX_2Y8qocU2fKQ"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://six-project-ot-integrate-8b707-default-rtdb.asia-southeast1.firebasedatabase.app"
#define FIREBASE_PROJECT_ID "six-project-ot-integrate-8b707"
=======
#define API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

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

void setup() {
  Serial.begin(SERIAL_BAUD);
  initHardware();

  wifiManager.enableStorage("upa");

  bootDiagnostic();

  wifiManager.setRestartOnSave(true);

  isProvisioningMode = wifiManager.isProvisioningRequested() || !wifiManager.hasStoredCredentials();
  setupWiFiManager(isProvisioningMode);

  if (isProvisioningMode) {
    return;
  }

  String ssid = wifiManager.loadStoredSSID();
  String pass = wifiManager.loadStoredPassword();
  if (ssid.length() == 0 || pass.length() == 0) {
    wifiManager.requestProvisioningRestart();
    return;
  }
  setupMesh(ssid, pass);
}

void loop() {
  if (portalRequested) {
    portalRequested = false;
    wifiManager.requestProvisioningRestart();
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
