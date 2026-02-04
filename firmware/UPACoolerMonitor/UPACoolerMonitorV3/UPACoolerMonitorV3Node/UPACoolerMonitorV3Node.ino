#include <UPAMesh.h>
#include <Preferences.h>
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

bool readFeedbackRawState() {
  if (feedbackMode == FEEDBACK_MODE_ANALOG) {
    lastFeedbackAdc = analogRead(FEEDBACK_ANALOG_PIN);
    return lastFeedbackAdc > feedbackThreshold;
  }

  lastFeedbackAdc = 0;
  return digitalRead(FEEDBACK_PIN) == FEEDBACK_ACTIVE_LEVEL;
}

void initHardware() {
  pinMode(FEEDBACK_PIN, INPUT_PULLUP);
  pinMode(FEEDBACK_ANALOG_PIN, INPUT);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(WIFI_LED_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF_LEVEL);
  digitalWrite(WIFI_LED_PIN, WIFI_LED_OFF_LEVEL);
  rawFeedbackState = readFeedbackRawState();
  debouncedFeedbackState = rawFeedbackState;
  feedbackOn = debouncedFeedbackState;
  lastRawChangeMs = millis();
  lastFeedbackChangeMs = lastRawChangeMs;
}

void setRelayState(bool shouldTurnOn) {
  isRelayOn = shouldTurnOn;
  digitalWrite(RELAY_PIN, isRelayOn ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
}

void startRelayPulse() {
  setRelayState(true);
  relayOffAt = millis() + relayPulseMs;
}

void handleRelayPulse() {
  if (!isRelayOn) {
    return;
  }

  if (millis() >= relayOffAt) {
    setRelayState(false);
  }
}

void updateFeedback() {
  bool rawState = readFeedbackRawState();
  unsigned long now = millis();

  if (rawState != rawFeedbackState) {
    rawFeedbackState = rawState;
    lastRawChangeMs = now;
  }

  if (now - lastRawChangeMs >= FEEDBACK_DEBOUNCE_MS) {
    if (debouncedFeedbackState != rawFeedbackState) {
      debouncedFeedbackState = rawFeedbackState;
      feedbackOn = debouncedFeedbackState;
      lastFeedbackChangeMs = now;
      blinkToggleCount++;

      if (blinkWindowStartMs == 0) {
        blinkWindowStartMs = now;
        blinkToggleCount = 1;
      }
    }
  }

  if (blinkWindowStartMs != 0 && now - blinkWindowStartMs > FEEDBACK_BLINK_WINDOW_MS) {
    blinkWindowStartMs = 0;
    blinkToggleCount = 0;
  }

  if (blinkToggleCount >= FEEDBACK_BLINK_TOGGLES) {
    feedbackState = FEEDBACK_ERROR;
  } else if (now - lastFeedbackChangeMs >= FEEDBACK_STABLE_MS) {
    feedbackState = feedbackOn ? FEEDBACK_ON : FEEDBACK_OFF;
  }
}

void logStatusIfNeeded() {
  unsigned long now = millis();
  if (now - lastStatusLog < STATUS_LOG_INTERVAL_MS) {
    return;
  }

  lastStatusLog = now;
  Serial.print(F("AC: "));
  if (feedbackState == FEEDBACK_ON) {
    Serial.print(F("ON"));
  } else if (feedbackState == FEEDBACK_OFF) {
    Serial.print(F("OFF"));
  } else {
    Serial.print(F("ERROR"));
  }

  Serial.print(F(" | raw: "));
  Serial.print(rawFeedbackState ? 1 : 0);
  Serial.print(F(" | toggles: "));
  Serial.print(blinkToggleCount);
  Serial.print(F(" | mode: "));
  Serial.print(feedbackMode == FEEDBACK_MODE_ANALOG ? F("analog") : F("digital"));
  Serial.print(F(" | threshold: "));
  Serial.print(feedbackThreshold);
  Serial.print(F(" | pulse: "));
  Serial.print(relayPulseMs);
  Serial.print(F(" | adc: "));
  Serial.print(lastFeedbackAdc);
  Serial.print(F(" | last: "));
  Serial.print(now - lastFeedbackChangeMs);
  Serial.println(F("ms"));
}

String getLedStateString() {
  if (feedbackState == FEEDBACK_ERROR) {
    return "blink";
  }
  if (feedbackState == FEEDBACK_ON) {
    return "on";
  }
  return "off";
}

void updateMeshIndicator() {
  bool isConnected = mesh.nodeCount() > 0;
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}

void sendStatusIfDue() {
  if (millis() - lastStatusUploadMs < STATUS_INTERVAL_MS) {
    return;
  }

  lastStatusUploadMs = millis();
  statusData.clear();
  statusData["ledState"] = getLedStateString();
  statusData["relayOn"] = isRelayOn;
  statusData["timestamp"] = static_cast<uint64_t>(millis());
  mesh.broadcast(MsgType::Status, statusData);
}

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
  if (type != MsgType::Control) {
    return;
  }

  JsonVariant data = doc["data"];
  if (data.isNull()) {
    return;
  }

  int state = data["state"] | 0;
  if (state == 1) {
    startRelayPulse();
  }

  int pulseValue = data["pulseMs"] | -1;
  if (pulseValue > 0) {
    uint16_t nextPulseMs = pulseValue > RELAY_PULSE_MAX_MS
                             ? RELAY_PULSE_MAX_MS
                             : static_cast<uint16_t>(pulseValue);
    if (nextPulseMs != relayPulseMs) {
      relayPulseMs = nextPulseMs;
      preferences.putUShort("pulseMs", relayPulseMs);
    }
  }

  int modeValue = data["feedbackMode"] | -1;
  if (modeValue == FEEDBACK_MODE_DIGITAL || modeValue == FEEDBACK_MODE_ANALOG) {
    uint8_t nextMode = static_cast<uint8_t>(modeValue);
    if (nextMode != feedbackMode) {
      feedbackMode = nextMode;
      preferences.putUChar("fbMode", feedbackMode);
    }
  }

  int thresholdValue = data["feedbackThreshold"] | -1;
  if (thresholdValue > 0) {
    uint16_t nextThreshold = thresholdValue > FEEDBACK_THRESHOLD_MAX
                               ? FEEDBACK_THRESHOLD_MAX
                               : static_cast<uint16_t>(thresholdValue);
    if (nextThreshold != feedbackThreshold) {
      feedbackThreshold = nextThreshold;
      preferences.putUShort("fbTh", feedbackThreshold);
    }
  }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
  if (status == DeliveryStatus::Failed) {
    Serial.printf("[FAIL] msg %u\n", msgId);
  }
}

void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u\n", mesh.nodeId(), mesh.nodeCount());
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
      if (command == "DEBUG_ON") {
        isStatusDebugEnabled = true;
      }
      if (command == "DEBUG_OFF") {
        isStatusDebugEnabled = false;
      }
      if (command == "PULSE") {
        startRelayPulse();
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
  Serial.print(F("  RELAY                 : "));
  Serial.println(isRelayOn ? F("ON") : F("OFF"));
  Serial.print(F("  FEEDBACK STATE        : "));
  if (feedbackState == FEEDBACK_ON) {
    Serial.println(F("ON"));
  } else if (feedbackState == FEEDBACK_OFF) {
    Serial.println(F("OFF"));
  } else {
    Serial.println(F("ERROR"));
  }
  Serial.print(F("  FEEDBACK RAW          : "));
  Serial.println(rawFeedbackState ? 1 : 0);
  Serial.print(F("  FEEDBACK DEBOUNCED    : "));
  Serial.println(debouncedFeedbackState ? 1 : 0);
  Serial.print(F("  BLINK TOGGLES         : "));
  Serial.println(blinkToggleCount);
}

void printHelp() {
  Serial.println(F("HELP:"));
  Serial.println(F("  STATUS   : show relay and feedback status"));
  Serial.println(F("  MEMSIZE  : show stack/heap status for Loop task"));
  Serial.println(F("  DEBUG_ON : enable status logging"));
  Serial.println(F("  DEBUG_OFF: disable status logging"));
  Serial.println(F("  PULSE    : trigger relay pulse"));
  Serial.println(F("  HELP     : show this list"));
}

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
