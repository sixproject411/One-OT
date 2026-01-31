#include <ArduinoJson.h>
#include <painlessMesh.h>

#include "Config.h"

Scheduler userScheduler;
painlessMesh mesh;

bool isRelayOn = false;
unsigned long relayOffAt = 0;
uint16_t relayPulseMs = RELAY_PULSE_DEFAULT_MS;

uint8_t feedbackMode = FEEDBACK_MODE_DIGITAL;
uint16_t feedbackThreshold = FEEDBACK_THRESHOLD_DEFAULT;
int lastFeedbackAdc = 0;

bool rawFeedbackState = false;
bool debouncedFeedbackState = false;
bool feedbackOn = false;
uint8_t feedbackState = FEEDBACK_OFF;
unsigned long lastRawChangeMs = 0;
unsigned long lastFeedbackChangeMs = 0;
unsigned long blinkWindowStartMs = 0;
uint8_t blinkToggleCount = 0;
unsigned long lastStatusLog = 0;
bool debugEnabled = true;

uint32_t gatewayNodeId = 0;

void sendStatus();

Task taskStatus(STATUS_INTERVAL_MS, TASK_FOREVER, &sendStatus);

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.setTimeout(20);
  initHardware();
  initMesh();
  userScheduler.addTask(taskStatus);
  taskStatus.enable();
}

void loop() {
  mesh.update();
  updateFeedback();
  handleRelayPulse();
  logStatusIfNeeded();
  handleUsbSerial();
}
