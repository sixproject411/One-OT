#include <ArduinoJson.h>
#include <painlessMesh.h>

#define SERIAL_BAUD 115200
#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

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
#define STATUS_LOG_INTERVAL_MS 500
#define STATUS_INTERVAL_MS 2000

#define DEVICE_ID "device-1"
#define DEVICE_NAME "Cooler Monitor A1"
#define DEVICE_LOCATION "Cooler Room"
#define DEVICE_FIRMWARE "1.0.0"

const uint8_t FEEDBACK_OFF = 0;
const uint8_t FEEDBACK_ON = 1;
const uint8_t FEEDBACK_ERROR = 2;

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

uint32_t gatewayNodeId = 0;

bool readFeedbackRawState();
void initHardware();
void setRelayState(bool shouldTurnOn);
void startRelayPulse();
void handleRelayPulse();
void updateFeedback();
void logStatusIfNeeded();
const char *getLedStateLabel();
void sendStatus();
void receivedCallback(uint32_t from, String &msg);
void sendAck(uint32_t to, int state);

Task taskStatus(STATUS_INTERVAL_MS, TASK_FOREVER, &sendStatus);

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
  digitalWrite(RELAY_PIN, RELAY_OFF_LEVEL);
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
  Serial.print("AC: ");
  if (feedbackState == FEEDBACK_ON) {
    Serial.print("ON");
  } else if (feedbackState == FEEDBACK_OFF) {
    Serial.print("OFF");
  } else {
    Serial.print("ERROR");
  }
  Serial.print(" | raw: ");
  Serial.print(rawFeedbackState ? 1 : 0);
  Serial.print(" | toggles: ");
  Serial.print(blinkToggleCount);
  Serial.print(" | mode: ");
  Serial.print(feedbackMode == FEEDBACK_MODE_ANALOG ? "analog" : "digital");
  Serial.print(" | threshold: ");
  Serial.print(feedbackThreshold);
  Serial.print(" | pulse: ");
  Serial.print(relayPulseMs);
  Serial.print(" | adc: ");
  Serial.print(lastFeedbackAdc);
  Serial.print(" | last: ");
  Serial.print(now - lastFeedbackChangeMs);
  Serial.println("ms");
}

const char *getLedStateLabel() {
  if (feedbackState == FEEDBACK_ERROR) {
    return "blink";
  }
  if (feedbackState == FEEDBACK_ON) {
    return "on";
  }
  return "off";
}

void sendStatus() {
  StaticJsonDocument<512> doc;
  doc["type"] = "status";
  doc["deviceId"] = DEVICE_ID;
  doc["deviceName"] = DEVICE_NAME;
  doc["location"] = DEVICE_LOCATION;
  doc["firmware"] = DEVICE_FIRMWARE;
  doc["nodeId"] = mesh.getNodeId();
  doc["ledState"] = getLedStateLabel();
  doc["timestamp"] = millis();
  doc["uptimeSeconds"] = millis() / 1000;
  doc["feedbackMode"] = feedbackMode;
  doc["feedbackThreshold"] = feedbackThreshold;
  doc["relayActive"] = isRelayOn;
  doc["rawFeedback"] = rawFeedbackState ? 1 : 0;
  doc["stableFeedback"] = debouncedFeedbackState ? 1 : 0;
  doc["adc"] = lastFeedbackAdc;
  String payload;
  serializeJson(doc, payload);
  if (gatewayNodeId != 0) {
    mesh.sendSingle(gatewayNodeId, payload);
  } else {
    mesh.sendBroadcast(payload);
  }
}

void sendAck(uint32_t to, int state) {
  StaticJsonDocument<256> doc;
  doc["type"] = "ack";
  doc["deviceId"] = DEVICE_ID;
  doc["nodeId"] = mesh.getNodeId();
  doc["state"] = state;
  doc["ts"] = millis();
  String payload;
  serializeJson(doc, payload);
  mesh.sendSingle(to, payload);
}

void receivedCallback(uint32_t from, String &msg) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    return;
  }

  const char *type = doc["type"] | "";
  if (strcmp(type, "hello") == 0) {
    const char *role = doc["role"] | "";
    if (strcmp(role, "gateway") == 0) {
      gatewayNodeId = from;
    }
    return;
  }

  if (strcmp(type, "control") != 0) {
    return;
  }

  const char *targetId = doc["deviceId"] | "";
  if (targetId[0] != '\0' && strcmp(targetId, DEVICE_ID) != 0) {
    return;
  }

  int state = doc["state"] | 0;
  if (doc.containsKey("pulseMs")) {
    int nextPulse = doc["pulseMs"].as<int>();
    if (nextPulse > 0 && nextPulse <= RELAY_PULSE_MAX_MS) {
      relayPulseMs = static_cast<uint16_t>(nextPulse);
    }
  }
  if (doc.containsKey("feedbackMode")) {
    int nextMode = doc["feedbackMode"].as<int>();
    if (nextMode == FEEDBACK_MODE_DIGITAL || nextMode == FEEDBACK_MODE_ANALOG) {
      feedbackMode = static_cast<uint8_t>(nextMode);
    }
  }
  if (doc.containsKey("feedbackThreshold")) {
    int nextThreshold = doc["feedbackThreshold"].as<int>();
    if (nextThreshold > 0 && nextThreshold <= FEEDBACK_THRESHOLD_MAX) {
      feedbackThreshold = static_cast<uint16_t>(nextThreshold);
    }
  }

  if (state == 1) {
    startRelayPulse();
  }

  sendAck(from, state);
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.setTimeout(20);
  initHardware();

  mesh.setDebugMsgTypes(ERROR | STARTUP);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, &userScheduler, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.onReceive(&receivedCallback);
  mesh.setContainsRoot(true);

  userScheduler.addTask(taskStatus);
  taskStatus.enable();
}

void loop() {
  mesh.update();
  updateFeedback();
  handleRelayPulse();
  logStatusIfNeeded();
}
