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
bool isStatusDebugEnabled = false;
uint16_t relayPulseMs = RELAY_PULSE_DEFAULT_MS;
uint8_t feedbackMode = FEEDBACK_MODE_DIGITAL;
uint16_t feedbackThreshold = FEEDBACK_THRESHOLD_DEFAULT;
uint16_t lastFeedbackAdc = 0;

uint32_t bridgeNodeId = 0;
unsigned long lastBridgeSeenMs = 0;
unsigned long lastStatusSendMs = 0;
unsigned long lastInfoSendMs = 0;
String lastLedState = "";
int lastControlState = 0;
unsigned long lastControlTriggerMs = 0;

void receivedCallback(uint32_t from, String &msg);
void handleSerialInput();
void printStatus();
void printHelp();
void printMemStatus(const char *tag);
void initHardware();
void updateFeedback();
void logStatusIfNeeded();
void handleRelayPulse();
void updateWifiIndicator();
void sendInfoIfDue();
void sendStatusIfDue();
void sendBlinkEventIfNeeded();
void handleControlMessage(FirebaseJson &json);
String getLedStateString();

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

void updateWifiIndicator() {
  bool isConnected = bridgeNodeId != 0 && mesh.isConnected(bridgeNodeId);
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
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

String getLedStateString() {
  if (feedbackState == FEEDBACK_ERROR) {
    return "blink";
  }
  if (feedbackState == FEEDBACK_ON) {
    return "on";
  }
  return "off";
}

void sendMessage(const String &msg) {
  if (bridgeNodeId != 0 && mesh.isConnected(bridgeNodeId)) {
    mesh.sendSingle(bridgeNodeId, msg);
  } else {
    mesh.sendBroadcast(msg);
  }
}

void sendInfoIfDue() {
  unsigned long now = millis();
  if (now - lastInfoSendMs < INFO_SEND_INTERVAL_MS) {
    return;
  }

  lastInfoSendMs = now;
  FirebaseJson json;
  json.set("type", "info");
  json.set("deviceId", DEVICE_ID);
  json.set("payload/name", DEVICE_NAME);
  json.set("payload/location", DEVICE_LOCATION);
  json.set("payload/firmware", DEVICE_FIRMWARE);
  String out;
  json.toString(out, false);
  sendMessage(out);
}

void sendStatusIfDue() {
  unsigned long now = millis();
  if (now - lastStatusSendMs < STATUS_SEND_INTERVAL_MS) {
    return;
  }

  lastStatusSendMs = now;
  FirebaseJson json;
  json.set("type", "status");
  json.set("deviceId", DEVICE_ID);
  json.set("payload/ledState", getLedStateString());
  json.set("payload/relay", isRelayOn ? 1 : 0);
  json.set("payload/raw", rawFeedbackState ? 1 : 0);
  json.set("payload/adc", static_cast<int>(lastFeedbackAdc));
  json.set("payload/feedbackState", static_cast<int>(feedbackState));
  json.set("payload/uptimeMs", static_cast<int>(now));
  String out;
  json.toString(out, false);
  sendMessage(out);
}

void sendBlinkEventIfNeeded() {
  String currentState = getLedStateString();
  if (currentState == "blink" && lastLedState != "blink") {
    FirebaseJson json;
    json.set("type", "blink_event");
    json.set("deviceId", DEVICE_ID);
    json.set("payload/uptimeMs", static_cast<int>(millis()));
    String out;
    json.toString(out, false);
    sendMessage(out);
  }
  lastLedState = currentState;
}

bool getJsonString(FirebaseJson &json, const String &path, String &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<String>();
    return true;
  }
  return false;
}

bool getJsonInt(FirebaseJson &json, const String &path, int &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<int>();
    return true;
  }
  return false;
}

void handleControlMessage(FirebaseJson &json) {
  String target;
  if (getJsonString(json, "deviceId", target) && target != DEVICE_ID) {
    return;
  }

  int state = 0;
  if (getJsonInt(json, "payload/state", state)) {
    unsigned long now = millis();
    if (state == 1) {
      if (lastControlState != 1 || now - lastControlTriggerMs >= CONTROL_RESET_MS) {
        startRelayPulse();
        lastControlTriggerMs = now;
      }
    } else {
      lastControlTriggerMs = 0;
    }
    lastControlState = state;
  }

  int pulseValue = 0;
  if (getJsonInt(json, "payload/pulseMs", pulseValue)) {
    if (pulseValue > 0) {
      uint16_t nextPulseMs = pulseValue > RELAY_PULSE_MAX_MS
                               ? RELAY_PULSE_MAX_MS
                               : static_cast<uint16_t>(pulseValue);
      if (nextPulseMs != relayPulseMs) {
        relayPulseMs = nextPulseMs;
        preferences.putUShort("pulseMs", relayPulseMs);
      }
    }
  }

  int modeValue = 0;
  if (getJsonInt(json, "payload/feedbackMode", modeValue)) {
    if (modeValue == FEEDBACK_MODE_DIGITAL || modeValue == FEEDBACK_MODE_ANALOG) {
      uint8_t nextMode = static_cast<uint8_t>(modeValue);
      if (nextMode != feedbackMode) {
        feedbackMode = nextMode;
        preferences.putUChar("fbMode", feedbackMode);
      }
    }
  }

  int thresholdValue = 0;
  if (getJsonInt(json, "payload/feedbackThreshold", thresholdValue)) {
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
}

void receivedCallback(uint32_t from, String &msg) {
  FirebaseJson json(msg);
  String type;
  if (!getJsonString(json, "type", type)) {
    return;
  }

  if (type == "bridge_announce") {
    bridgeNodeId = from;
    lastBridgeSeenMs = millis();
    return;
  }

  if (type == "control") {
    handleControlMessage(json);
  }
}

void setupMesh() {
  mesh.setDebugMsgTypes(ERROR | STARTUP | CONNECTION);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.setContainsRoot(true);
  mesh.onReceive(&receivedCallback);
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  preferences.begin("cooler", false);
  relayPulseMs = preferences.getUShort("pulseMs", RELAY_PULSE_DEFAULT_MS);
  feedbackMode = preferences.getUChar("fbMode", FEEDBACK_MODE_DIGITAL);
  feedbackThreshold = preferences.getUShort("fbTh", FEEDBACK_THRESHOLD_DEFAULT);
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
  if (isStatusDebugEnabled) {
    logStatusIfNeeded();
  }
  sendInfoIfDue();
  sendStatusIfDue();
  sendBlinkEventIfNeeded();
}
