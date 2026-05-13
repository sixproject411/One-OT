#include <DHT.h>
#include <Preferences.h>
#include "esp_system.h"
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "Config.h"
#include <Wire.h>
#include <VL53L0X.h>
#include "esp_private/periph_ctrl.h"
#include "soc/periph_defs.h"
#include <UPAMesh.h>

DHT dht(PIN_DHT, DHT_TYPE);
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;
Preferences configPrefs;
UPAMesh mesh;

volatile float currentTemperature = 0.0;
volatile float currentHumidity = 0.0;
volatile uint16_t currentDistance1Mm = 0;
volatile uint16_t currentDistance2Mm = 0;

bool dhtReadOk = false;
volatile bool distanceSensor1Ok = false;
volatile bool distanceSensor2Ok = false;
volatile bool distance1ReadOk = false;
volatile bool distance2ReadOk = false;
volatile bool distance1TimedOut = false;
volatile bool distance2TimedOut = false;
volatile bool distance1OutOfRange = false;
volatile bool distance2OutOfRange = false;
bool temperatureReadOk = false;
bool humidityReadOk = false;
volatile bool i2cBus1Irrecoverable = false;
volatile bool i2cBus2Irrecoverable = false;
volatile bool i2cBusIrrecoverable = false;
bool sensor1StableDetected = false;
bool sensor2StableDetected = false;
bool slotS1Occupied = false;
bool slotS2Occupied = false;
bool alarmActive = false;

unsigned long lastDHTReadAt = 0;
volatile unsigned long slotS1StartedAt = 0;
volatile unsigned long slotS2StartedAt = 0;
volatile unsigned long sensor1FaultStartedAt = 0;
volatile unsigned long sensor2FaultStartedAt = 0;
volatile unsigned long trayHoldMs = DEFAULT_TRAY_HOLD_MS;

volatile uint8_t activeAlarmPattern = ALARM_PATTERN_NONE;

volatile bool sensorDataUpdated = false;
TaskHandle_t vl53l0xTaskHandle = NULL;

uint8_t lastResetReason = ESP_RST_POWERON;
RTC_DATA_ATTR uint32_t bootCount = 0;
bool resetReasonSent = false;

const unsigned long buzzerPatternS1[BUZZER_PATTERN_S1_LEN] = {
  150UL,
  150UL,
  150UL,
  150UL,
  150UL,
  800UL,
};
const unsigned long buzzerPatternS2[BUZZER_PATTERN_S2_LEN] = {
  150UL,
  50UL,
  150UL,
  300UL,
  150UL,
  50UL,
  150UL,
  300UL,
  150UL,
  50UL,
  150UL,
  800UL,
};

volatile unsigned long warningThresholds[WARN_STAGE_COUNT] = {
  DEFAULT_WARN_THRESHOLD_1_MS,
  DEFAULT_WARN_THRESHOLD_2_MS,
  DEFAULT_WARN_THRESHOLD_3_MS,
  DEFAULT_WARN_THRESHOLD_4_MS,
  DEFAULT_WARN_THRESHOLD_5_MS,
};

String getDistanceErr(bool sensorOk, bool readOk, bool timedOut, bool outOfRange) {
  if (!sensorOk) return "SENSOR";
  if (outOfRange) return "OOL";
  if (timedOut) return "TIMEOUT";
  if (!readOk) return "ERROR";
  return "";
}

String formatJsonFloat(float value, unsigned int decimals) {
  if (isnan(value) || isinf(value)) {
    return "null";
  }
  return String(value, decimals);
}

void sendNodeStatus() {
  const unsigned long now = millis();
  String json;
  json.reserve(270);
  json += "{\"id\":";
  json += mesh.getNodeId();
  json += ",\"did\":\"";
  json += DEVICE_ID;
  json += "\"";
  json += ",\"b\":";
  json += bootCount;
  if (!resetReasonSent) {
    json += ",\"rr\":";
    json += lastResetReason;
    resetReasonSent = true;
  }
  json += ",\"t\":";
  json += formatJsonFloat(currentTemperature, 1);
  json += ",\"h\":";
  json += formatJsonFloat(currentHumidity, 1);
  json += ",\"d1\":";
  json += currentDistance1Mm;
  json += ",\"d1Ok\":";
  json += distanceSensor1Ok && distance1ReadOk && !distance1TimedOut && !distance1OutOfRange ? "true" : "false";
  {
    String err = getDistanceErr(distanceSensor1Ok, distance1ReadOk, distance1TimedOut, distance1OutOfRange);
    if (err.length() > 0) {
      json += ",\"d1Err\":\"";
      json += err;
      json += "\"";
    }
  }
  json += ",\"d2\":";
  json += currentDistance2Mm;
  json += ",\"d2Ok\":";
  json += distanceSensor2Ok && distance2ReadOk && !distance2TimedOut && !distance2OutOfRange ? "true" : "false";
  {
    String err = getDistanceErr(distanceSensor2Ok, distance2ReadOk, distance2TimedOut, distance2OutOfRange);
    if (err.length() > 0) {
      json += ",\"d2Err\":\"";
      json += err;
      json += "\"";
    }
  }
  json += ",\"s1\":";
  json += slotS1Occupied ? "true" : "false";
  json += ",\"s2\":";
  json += slotS2Occupied ? "true" : "false";
  json += ",\"s1t\":";
  json += slotS1Occupied ? (now - slotS1StartedAt) / 1000UL : 0UL;
  json += ",\"s2t\":";
  json += slotS2Occupied ? (now - slotS2StartedAt) / 1000UL : 0UL;
  json += ",\"al\":";
  json += activeAlarmPattern;
  json += ",\"i2c\":";
  json += i2cBusIrrecoverable ? "true" : "false";
  json += ",\"up\":";
  json += now / 1000UL;
  json += "}";
  mesh.sendToBridge(json);
}

void handleMeshReceive(uint32_t from, const String &msg) {
  Serial.printf("[NODE] from %u: %s\n", from, msg.c_str());
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  lastResetReason = esp_reset_reason();
  printResetReason();
  initConfig();
  bootCount++;
  Serial.printf("[NODE] bootCount=%lu reason=%u\n", bootCount, lastResetReason);
  initRelay();
  initAlarm();
  initDHT22();

  xTaskCreatePinnedToCore(vl53l0xTask, "vl53l0x", 4096, NULL, 2, &vl53l0xTaskHandle, 1);

  mesh.onReceive(handleMeshReceive);
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_NODE, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);
}

void loop() {
  mesh.loop();

  const unsigned long now = millis();
  bool shouldPrint = false;

  if (now - lastDHTReadAt >= DHT_READ_INTERVAL_MS) {
    lastDHTReadAt = now;
    float temp, hum;
    dhtReadOk = readDHT22(temp, hum);
    temperatureReadOk = dhtReadOk;
    humidityReadOk = dhtReadOk;
    if (dhtReadOk) {
      currentTemperature = temp;
      currentHumidity = hum;
    }
    shouldPrint = true;
  }

  if (sensorDataUpdated) {
    sensorDataUpdated = false;
    shouldPrint = true;
  }

  updateTrayAlarm(now);
  updateLamps(now);

  if (shouldPrint) {
    printSensorLine();
  }

  updateAlarm();
  updateIndicator();

  static uint8_t lastSentAlarm = UINT8_MAX;
  if (activeAlarmPattern != lastSentAlarm) {
    sendNodeStatus();
    lastSentAlarm = activeAlarmPattern;
    lastNodeSendAt = millis();
  }

  static unsigned long lastNodeSendAt = 0;
  if (lastNodeSendAt == 0) {
    lastNodeSendAt = millis() - NODE_SEND_INTERVAL_MS + (esp_random() % (NODE_STAGGER_MAX_MS + 1));
  }
  if (now - lastNodeSendAt >= NODE_SEND_INTERVAL_MS) {
    sendNodeStatus();
    lastNodeSendAt = now;
  }
}
