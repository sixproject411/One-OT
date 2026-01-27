#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define FIREBASE_ASYNC_QUEUE_LIMIT 50

#include <EasyButton.h>
#include <FirebaseClient.h>
#include <WiFiConnectionManager.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "ExampleFunctions.h"
#include "esp_heap_caps.h"
#include "Config.h"
#include <time.h>

EasyButton button(BUTTON_PIN, BUTTON_DEBOUNCE_MS, true, true);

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

bool firebaseInitialized = false;
bool infoSent = false;
bool timeReady = false;
unsigned long lastStatusUploadMs = 0;
unsigned long lastControlPollMs = 0;
String lastControlRequestId = "";
String lastLedState = "";

void setup() {
  Serial.begin(SERIAL_BAUD);
  initHardware();
  button.begin();
  button.onPressed(onButtonPressed);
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
  button.read();
  updateFeedback();
  handleRelayPulse();
  handleFirebaseTasks();
}
