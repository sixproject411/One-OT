#include <Arduino.h>
#include <painlessMesh.h>
#include <Preferences.h>
#include <FirebaseJson.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "esp_heap_caps.h"
#include "Config.h"

enum FeedbackState {
  FEEDBACK_OFF,
  FEEDBACK_ON,
  FEEDBACK_ERROR
};

painlessMesh mesh;
Preferences preferences;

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
bool debugSerial = false;
bool debugMeshTx = false;
bool debugMeshRx = false;
uint16_t relayPulseMs = RELAY_PULSE_DEFAULT_MS;
uint8_t feedbackMode = FEEDBACK_MODE_DIGITAL;
uint16_t feedbackThreshold = FEEDBACK_THRESHOLD_DEFAULT;
uint8_t feedbackActiveLevel = FEEDBACK_ACTIVE_LEVEL_DEFAULT;
uint16_t lastFeedbackAdc = 0;

uint32_t bridgeNodeId = 0;
unsigned long lastBridgeSeenMs = 0;
unsigned long lastStatusSendMs = 0;
unsigned long lastInfoSendMs = 0;
String lastLedState = "";
String lastControlMsgId = "";

void setup() {
  Serial.begin(SERIAL_BAUD);
  preferences.begin("cooler", false);
  relayPulseMs = preferences.getUShort("pulseMs", RELAY_PULSE_DEFAULT_MS);
  feedbackMode = preferences.getUChar("fbMode", FEEDBACK_MODE_DIGITAL);
  feedbackThreshold = preferences.getUShort("fbTh", FEEDBACK_THRESHOLD_DEFAULT);
  feedbackActiveLevel = preferences.getUChar("fbLevel", FEEDBACK_ACTIVE_LEVEL_DEFAULT);
  initHardware();
  setRelayState(false);
  setupMesh();
}

void loop() {
  mesh.update();
  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
  }
  updateWifiIndicator();
  updateFeedback();
  handleRelayPulse();
  if (debugSerial) {
    logStatusIfNeeded();
  }
  sendInfoIfDue();
  sendStatusIfDue();
  sendBlinkEventIfNeeded();
}
