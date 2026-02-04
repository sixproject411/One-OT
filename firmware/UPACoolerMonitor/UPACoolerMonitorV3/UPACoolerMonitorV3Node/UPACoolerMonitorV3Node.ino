#include <UPAMesh.h>
#include <Preferences.h>
#include <WiFi.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "esp_heap_caps.h"

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "device-1"

#define FEEDBACK_PIN 13
#define RELAY_PIN 27
#define FEEDBACK_ANALOG_PIN 32

#define RELAY_ON_LEVEL HIGH
#define RELAY_OFF_LEVEL LOW

#define FEEDBACK_ACTIVE_LEVEL HIGH

#define RELAY_PULSE_DEFAULT_MS 200
#define RELAY_PULSE_MAX_MS 5000
#define FEEDBACK_MODE_DIGITAL 0
#define FEEDBACK_MODE_ANALOG 1
#define FEEDBACK_THRESHOLD_DEFAULT 2000
#define FEEDBACK_THRESHOLD_MAX 4095
#define FEEDBACK_DEBOUNCE_MS 80
#define FEEDBACK_STABLE_MS 3000
#define FEEDBACK_BLINK_WINDOW_MS 3000
#define FEEDBACK_BLINK_TOGGLES 4

#define SERIAL_BAUD 115200
#define STATUS_LOG_INTERVAL_MS 500
#define STATUS_INTERVAL_MS 2000

#define WIFI_LED_PIN 2
#define WIFI_LED_ON_LEVEL HIGH
#define WIFI_LED_OFF_LEVEL LOW

enum FeedbackState {
  FEEDBACK_OFF,
  FEEDBACK_ON,
  FEEDBACK_ERROR
};

UPAMesh mesh(Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint8_t findMeshChannel() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(50);

  int16_t n = WiFi.scanNetworks(false, true);
  int bestRssi = -1000;
  uint8_t bestChannel = 0;
  for (int16_t i = 0; i < n; ++i) {
    if (WiFi.SSID(i) != String(MESH_PREFIX)) {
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
unsigned long lastStatusUploadMs = 0;
uint16_t lastFeedbackAdc = 0;
uint16_t relayPulseMs = RELAY_PULSE_DEFAULT_MS;
uint8_t feedbackMode = FEEDBACK_MODE_DIGITAL;
uint16_t feedbackThreshold = FEEDBACK_THRESHOLD_DEFAULT;
bool isStatusDebugEnabled = false;

Preferences preferences;
String serialInputBuffer = "";
volatile bool shouldReportMem = false;
volatile bool memReportLoopPrinted = false;
JsonDocument statusData;

void setup() {
  Serial.begin(SERIAL_BAUD);
  preferences.begin("cooler", false);
  relayPulseMs = preferences.getUShort("pulseMs", RELAY_PULSE_DEFAULT_MS);
  feedbackMode = preferences.getUChar("fbMode", FEEDBACK_MODE_DIGITAL);
  feedbackThreshold = preferences.getUShort("fbTh", FEEDBACK_THRESHOLD_DEFAULT);
  initHardware();
  setRelayState(false);

  ReliabilityConfig config;
  config.maxRetries = 3;
  config.adaptiveTimeout = true;
  config.baseTimeoutPerHopMs = 150;
  config.enableHeartbeat = true;
  config.heartbeatIntervalMs = 60000;
  mesh.setConfig(config);

  mesh.onReceive(onReceive);
  mesh.onDelivery(onDelivery);
  mesh.onChangedConnections(onChangedConnections);

  mesh.setChannel(findMeshChannel());
  mesh.begin();
  Serial.printf("[MESH] Started, ID=%u\n", mesh.nodeId());
}

void loop() {
  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
  }

  mesh.loop();
  updateFeedback();
  handleRelayPulse();
  updateMeshIndicator();
  if (isStatusDebugEnabled) {
    logStatusIfNeeded();
  }
  sendStatusIfDue();
}
