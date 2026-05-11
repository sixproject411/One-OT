#include <DHT.h>
#include <WiFi.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <LittleFS.h>
#include <Preferences.h>

#include "esp_system.h"

#include "Config.h"

#include <Wire.h>
#include <VL53L0X.h>
#include "esp_private/periph_ctrl.h"
#include "soc/periph_defs.h"

DHT dht(PIN_DHT, DHT_TYPE);
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;
AsyncWebServer server(HTTP_PORT);
Preferences configPrefs;

float currentTemperature = 0.0;
float currentHumidity = 0.0;
uint16_t currentDistance1Mm = 0;
uint16_t currentDistance2Mm = 0;

bool dhtReadOk = false;
bool distanceSensor1Ok = false;
bool distanceSensor2Ok = false;
bool distance1ReadOk = false;
bool distance2ReadOk = false;
bool distance1TimedOut = false;
bool distance2TimedOut = false;
bool distance1OutOfRange = false;
bool distance2OutOfRange = false;
bool temperatureReadOk = false;
bool humidityReadOk = false;
bool i2cBus1Irrecoverable = false;
bool i2cBus2Irrecoverable = false;
bool i2cBusIrrecoverable = false;
bool sensor1StableDetected = false;
bool sensor2StableDetected = false;
bool slotS1Occupied = false;
bool slotS2Occupied = false;
bool alarmActive = false;

unsigned long lastDHTReadAt = 0;
unsigned long lastDistanceReadAt = 0;
unsigned long slotS1StartedAt = 0;
unsigned long slotS2StartedAt = 0;
unsigned long sensor1FaultStartedAt = 0;
unsigned long sensor2FaultStartedAt = 0;
unsigned long trayHoldMs = DEFAULT_TRAY_HOLD_MS;

uint8_t activeAlarmPattern = ALARM_PATTERN_NONE;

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

unsigned long warningThresholds[WARN_STAGE_COUNT] = {
  DEFAULT_WARN_THRESHOLD_1_MS,
  DEFAULT_WARN_THRESHOLD_2_MS,
  DEFAULT_WARN_THRESHOLD_3_MS,
  DEFAULT_WARN_THRESHOLD_4_MS,
  DEFAULT_WARN_THRESHOLD_5_MS,
};

void setup() {
  Serial.begin(SERIAL_BAUD);
  initConfig();
#if ENABLE_WEB_SERVER
  initWebServer();
#endif
  initRelay();
  initAlarm();
  initDHT22();
  distanceSensor1Ok = initVL53L0X(distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1, 0);
  distanceSensor2Ok = initVL53L0X(distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2, 1);
  performPOST();
}

void loop() {
  const unsigned long now = millis();
  bool shouldPrint = false;

  if (now - lastDHTReadAt >= DHT_READ_INTERVAL_MS) {
    lastDHTReadAt = now;
    dhtReadOk = readDHT22(currentTemperature, currentHumidity);
    temperatureReadOk = dhtReadOk;
    humidityReadOk = dhtReadOk;
    shouldPrint = true;
  }

  if (now - lastDistanceReadAt >= VL53L0X_READ_INTERVAL_MS) {
    lastDistanceReadAt = now;
    distance1ReadOk = false;
    distance2ReadOk = false;
    distance1TimedOut = false;
    distance2TimedOut = false;
    distance1OutOfRange = false;
    distance2OutOfRange = false;

    if (distanceSensor1Ok) {
      distance1ReadOk = readVL53L0X(distanceSensor1, currentDistance1Mm, PIN_SDA_1, PIN_SCL_1);
      distance1TimedOut = !distance1ReadOk;

      if (distance1ReadOk && (currentDistance1Mm <= VL53L0X_MIN_SIGNAL_MM || currentDistance1Mm >= VL53L0X_MAX_SIGNAL_MM)) {
        distance1OutOfRange = true;
        distance1ReadOk = false;
      }
    } else {
      distance1ReadOk = false;
    }

    if (distanceSensor1Ok && !distance1TimedOut) {
      sensor1FaultStartedAt = 0;
    } else if (sensor1FaultStartedAt == 0) {
      sensor1FaultStartedAt = now;
    }

    if (distanceSensor2Ok) {
      distance2ReadOk = readVL53L0X(distanceSensor2, currentDistance2Mm, PIN_SDA_2, PIN_SCL_2);
      distance2TimedOut = !distance2ReadOk;

      if (distance2ReadOk && (currentDistance2Mm <= VL53L0X_MIN_SIGNAL_MM || currentDistance2Mm >= VL53L0X_MAX_SIGNAL_MM)) {
        distance2OutOfRange = true;
        distance2ReadOk = false;
      }
    } else {
      distance2ReadOk = false;
    }

    if (distanceSensor2Ok && !distance2TimedOut) {
      sensor2FaultStartedAt = 0;
    } else if (sensor2FaultStartedAt == 0) {
      sensor2FaultStartedAt = now;
    }

    updateI2CRecovery(now);

    shouldPrint = true;
  }

  updateTrayAlarm(now);
  updateLamps(now);

  if (shouldPrint) {
    printSensorLine();
  }

  updateAlarm();
  updateIndicator();
}
