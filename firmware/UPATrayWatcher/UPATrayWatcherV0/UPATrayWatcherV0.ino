#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE

#include <EasyButton.h>
#include <WiFiManager.h>
#include <ESPmDNS.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "esp_heap_caps.h"
#include <FirebaseClient.h>
#include <ExampleFunctions.h>
#include <time.h>
#include "Config.h"
#include "esp_task_wdt.h"

const unsigned long MILESTONES[NUM_LEVELS] = {
  LEVEL_1_MS, LEVEL_2_MS, LEVEL_3_MS, LEVEL_4_MS, LEVEL_5_MS,
  LEVEL_6_MS, LEVEL_7_MS, LEVEL_8_MS, LEVEL_9_MS, LEVEL_10_MS,
  LEVEL_11_MS, LEVEL_12_MS, LEVEL_13_MS, LEVEL_14_MS, LEVEL_15_MS
};

EasyButton sensor(SENSOR_PIN, SENSOR_DEBOUNCE_MS, true, true);

TaskHandle_t wifiTaskHandle = NULL;

WiFiManager wm;
volatile bool wifiConfigMode = false;
volatile bool wifiConnected = false;
volatile bool internetConnected = false;
unsigned long lastWiFiCheck = 0;
unsigned long lastInternetCheck = 0;
unsigned long lastReconnectAttempt = 0;
unsigned long offlineStartTime = 0;
bool wasInternetConnected = false;
unsigned long lastInternetCheckMs = 0;
unsigned long lastInternetLatencyMs = 0;
bool lastInternetCheckOk = false;
unsigned long lastWiFiReasonLogMs = 0;
uint8_t lastWiFiReason = 255;
unsigned long lastInternetReasonLogMs = 0;
String lastInternetFailReason = "";
bool firebaseReachable = false;
bool lastFirebaseReachable = false;
unsigned long lastFirebaseReachCheckMs = 0;
unsigned long lastFirebaseReachLogMs = 0;

volatile bool sensorPressedState = false;

volatile uint8_t currentLevel = 0;
bool continuousMode = false;
bool isBeeping = false;
uint8_t beepsRemaining = 0;
bool buzzerState = false;
unsigned long lastBeepTime = 0;

SSL_CLIENT ssl_client;

using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);
UserAuth user_auth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult firebaseResult;
AsyncResult firestoreResult;

uint8_t previousAlarmLevel = 0;
unsigned long lastFirebaseSync = 0;
bool firebaseInitialized = false;
bool historySent = false;
bool timeSynced = false;
bool timeSyncRequested = false;
bool historyPending = false;
uint8_t historyPendingLevel = 0;
unsigned long lastFirebaseErrorLogMs = 0;
unsigned long lastFirebaseEventLogMs = 0;
unsigned long lastFirebaseStatusLogMs = 0;
unsigned long lastReconnectLogMs = 0;
unsigned long lastFirebaseDebugLogMs = 0;
unsigned long lastFirebaseResultLogMs = 0;
bool statusUpdatePending = false;
unsigned long statusUpdateQueuedAt = 0;
unsigned long lastStatusUpdateResultLogMs = 0;
unsigned long lastStatusUpdateErrorLogMs = 0;
volatile bool shouldReportMem = false;
volatile bool memReportLoopPrinted = false;
String serialInputBuffer = "";

enum DeviceInfoState {
  INFO_PENDING,
  INFO_SENDING,
  INFO_SENT
};

DeviceInfoState deviceInfoState = INFO_PENDING;
unsigned long lastDeviceInfoAttempt = 0;

void setup() {
  Serial.begin(SERIAL_BAUD);
  sensor.begin();
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  esp_task_wdt_deinit();

  Serial.print(F("TrayWatcher V2.0 | "));
  Serial.println(F(MODE_NAME));

  xTaskCreatePinnedToCore(
    wifiTask,
    "WiFiTask",
    WIFI_TASK_STACK_SIZE,
    NULL,
    WIFI_TASK_PRIORITY,
    &wifiTaskHandle,
    WIFI_TASK_CORE);

  Serial.println(F("Ready!"));
}

void loop() {
  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
  }

  sensor.read();

  if (sensor.isReleased()) {
    resetAlarmSystem();
    sensorPressedState = false;
    return;
  }

  sensorPressedState = sensor.isPressed();

  if (!continuousMode) {
    checkAlarmMilestones();
  }

  updateBeepPattern();
}
