#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define FIREBASE_ASYNC_QUEUE_LIMIT 13

#include <FirebaseClient.h>
#include <Preferences.h>
#include <WiFiConnectionManager.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "ExampleFunctions.h"
#include "esp_heap_caps.h"
#include "Config.h"
#include <time.h>

enum FeedbackState {
  FEEDBACK_OFF,
  FEEDBACK_ON,
  FEEDBACK_ERROR
};

bool isRelayOn = false;
bool feedbackOn = false;
bool rawFeedbackState = false;
bool debouncedFeedbackState = false;
FeedbackState feedbackState = FEEDBACK_OFF;
unsigned long lastStatusLog = 0;
unsigned long relayOffAt = 0;
unsigned long lastFeedbackChangeMs = 0;
unsigned long lastRawChangeMs = 0;
unsigned long blinkWindowStartMs = 0;
uint8_t blinkToggleCount = 0;
volatile bool shouldReportMem = false;
volatile bool memReportLoopPrinted = false;
String serialInputBuffer = "";
WiFiConnectionManager wifiManager;
WiFiConnectionManager::Config wifiConfig;

SSL_CLIENT ssl_client;

using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);

UserAuth user_auth(API_KEY, USER_EMAIL, USER_PASSWORD, 3000);
FirebaseApp app;
RealtimeDatabase Database;
Firestore::Documents Docs;
AsyncResult firebaseResult;
AsyncResult controlResult;
AsyncResult pulseResult;
AsyncResult feedbackModeResult;
AsyncResult feedbackThresholdResult;

bool firebaseInitialized = false;
bool infoSent = false;
bool timeReady = false;
unsigned long lastStatusUploadMs = 0;
unsigned long lastControlPollMs = 0;
unsigned long lastSettingsPollMs = 0;
String lastLedState = "";
int lastControlState = 0;
bool isStatusDebugEnabled = false;
unsigned long lastControlTriggerMs = 0;
uint16_t relayPulseMs = RELAY_PULSE_DEFAULT_MS;
uint8_t feedbackMode = FEEDBACK_MODE_DIGITAL;
uint16_t feedbackThreshold = FEEDBACK_THRESHOLD_DEFAULT;
uint16_t lastFeedbackAdc = 0;
Preferences preferences;

void setup() {
  Serial.begin(SERIAL_BAUD);
  preferences.begin("cooler", false);
  relayPulseMs = preferences.getUShort("pulseMs", RELAY_PULSE_DEFAULT_MS);
  feedbackMode = preferences.getUChar("fbMode", FEEDBACK_MODE_DIGITAL);
  feedbackThreshold = preferences.getUShort("fbTh", FEEDBACK_THRESHOLD_DEFAULT);
  initHardware();
  setRelayState(false);
  setupWiFiManager();
}

void loop() {
  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
  }

  runWiFiManager();
  updateWifiIndicator();
  updateFeedback();
  handleRelayPulse();
  if (isStatusDebugEnabled) {
    logStatusIfNeeded();
  }
  handleFirebaseTasks();
}
