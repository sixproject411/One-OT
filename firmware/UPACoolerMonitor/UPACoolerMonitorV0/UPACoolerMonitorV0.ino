#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE

#include <EasyButton.h>
#include <ESPmDNS.h>
#include <FirebaseClient.h>
#include <WiFiManager.h>
#include <ExampleFunctions.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "esp_heap_caps.h"
#include <time.h>
#include "Config.h"
#include "esp_task_wdt.h"

EasyButton button(BUTTON_PIN, BUTTON_DEBOUNCE_MS, true, true);

enum FeedbackState {
  FEEDBACK_OFF,
  FEEDBACK_ON,
  FEEDBACK_ERROR
};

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

bool isRelayOn = false;
bool feedbackOn = false;
bool rawFeedbackState = false;
bool debouncedFeedbackState = false;
FeedbackState feedbackState = FEEDBACK_OFF;
FeedbackState previousFeedbackState = FEEDBACK_OFF;
FeedbackState lastHistoryState = FEEDBACK_OFF;
unsigned long lastStatusLog = 0;
unsigned long relayOffAt = 0;
unsigned long lastFeedbackChangeMs = 0;
unsigned long lastRawChangeMs = 0;
unsigned long blinkWindowStartMs = 0;
uint8_t blinkToggleCount = 0;

SSL_CLIENT ssl_client, control_ssl_client;

using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client), controlStreamClient(control_ssl_client);
UserAuth user_auth(FIREBASE_API_KEY, FIREBASE_AUTH_EMAIL, FIREBASE_AUTH_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult firebaseResult;
AsyncResult firestoreResult;

unsigned long lastFirebaseSync = 0;
bool firebaseInitialized = false;
bool timeSynced = false;
bool timeSyncRequested = false;
bool historyPending = false;
bool historySent = false;
FeedbackState historyPendingState = FEEDBACK_OFF;
unsigned long lastControlPulseMs = 0;
String lastControlRequestId = "";
String controlAction = "";
String controlStatus = "";
String controlRequestId = "";
bool controlStreamStarted = false;
unsigned long lastFirebaseErrorLogMs = 0;
unsigned long lastFirebaseEventLogMs = 0;
unsigned long lastFirebaseStatusLogMs = 0;
unsigned long lastControlStreamLogMs = 0;
unsigned long lastReconnectLogMs = 0;
unsigned long lastFirebaseDebugLogMs = 0;
unsigned long lastFirebaseResultLogMs = 0;
bool statusUpdatePending = false;
unsigned long statusUpdateQueuedAt = 0;
bool controlUpdatePending = false;
unsigned long controlUpdateQueuedAt = 0;
unsigned long lastStatusUpdateResultLogMs = 0;
unsigned long lastStatusUpdateErrorLogMs = 0;
unsigned long lastControlUpdateResultLogMs = 0;
unsigned long lastControlUpdateErrorLogMs = 0;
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
  initHardware();
  button.begin();
  button.onPressed(onButtonPressed);
  setRelayState(false);

  esp_task_wdt_deinit();

  xTaskCreatePinnedToCore(
    wifiTask,
    "WiFiTask",
    WIFI_TASK_STACK_SIZE,
    NULL,
    WIFI_TASK_PRIORITY,
    &wifiTaskHandle,
    WIFI_TASK_CORE);
}

void loop() {
  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
  }

  button.read();
  updateFeedback();

  if (feedbackState == FEEDBACK_ERROR && lastHistoryState != FEEDBACK_ERROR) {
    historyPending = true;
    historySent = false;
    historyPendingState = feedbackState;
    lastHistoryState = feedbackState;
  } else if (feedbackState != FEEDBACK_ERROR) {
    lastHistoryState = feedbackState;
  }

  handleRelayPulse();
  // logStatusIfNeeded();
}
