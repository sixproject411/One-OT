#include <DHT.h>
#include <WiFi.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <LittleFS.h>
#include <Preferences.h>

#include "esp_task_wdt.h"
#include "esp_system.h"
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"

#include "Config.h"

#if USE_SOFTWARE_I2C
#include <ESP32_SoftWire.h>
#include "VL53L0XSoft.h"
#else
#include <Wire.h>
#include <VL53L0X.h>
#include "esp_private/periph_ctrl.h"
#include "soc/periph_defs.h"
#endif

DHT dht(PIN_DHT, DHT_TYPE);
#if USE_SOFTWARE_I2C
SoftWire I2C_A;
SoftWire I2C_B;
VL53L0XSoft distanceSensor1;
VL53L0XSoft distanceSensor2;
#else
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;
#endif
hw_timer_t *secondaryWatchdogTimer = nullptr;
AsyncWebServer server(HTTP_PORT);
Preferences configPrefs;

float currentTemperature = 0.0;
float currentHumidity = 0.0;
uint16_t currentDistance1Mm = 0;
uint16_t currentDistance2Mm = 0;

char simulationInputBuffer[SIMULATION_INPUT_BUFFER_SIZE];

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

unsigned long lastDHTReadAt = 0;
unsigned long lastDistanceReadAt = 0;
unsigned long lastSimulationStatusPrintedAt = 0;
unsigned long buzzerStepStartedAt = 0;
unsigned long slotS1StartedAt = 0;
unsigned long slotS2StartedAt = 0;
unsigned long pendingTransferTrayStartedAt = 0;
unsigned long pendingTransferCreatedAt = 0;
unsigned long sensor1DebounceStartedAt = 0;
unsigned long sensor2DebounceStartedAt = 0;
unsigned long sensor1FaultStartedAt = 0;
unsigned long sensor2FaultStartedAt = 0;
unsigned long indicatorStepStartedAt = 0;
unsigned long lamp1StepStartedAt = 0;
unsigned long lamp2StepStartedAt = 0;
unsigned long lastI2cRecoveryAt = 0;
unsigned long trayHoldMs = DEFAULT_TRAY_HOLD_MS;

bool alarmActive = false;
bool sensor1RawDetected = false;
bool sensor2RawDetected = false;
bool sensor1StableDetected = false;
bool sensor2StableDetected = false;
bool sensor1CandidateDetected = false;
bool sensor2CandidateDetected = false;
bool sensor1Debouncing = false;
bool sensor2Debouncing = false;
bool previousSensor1Detected = false;
bool previousSensor2Detected = false;
bool slotS1Occupied = false;
bool slotS2Occupied = false;
bool alarmOneShot = false;
bool pendingTransferActive = false;
bool i2cBusIrrecoverable = false;
bool lamp1Active = false;
bool lamp2Active = false;
bool slotS1WarningFired[WARN_STAGE_COUNT] = { false, false, false, false, false };
bool slotS2WarningFired[WARN_STAGE_COUNT] = { false, false, false, false, false };
bool pendingTransferWarningFired[WARN_STAGE_COUNT] = { false, false, false, false, false };

volatile uint32_t secondaryWatchdogHeartbeat = 0;
volatile uint32_t secondaryWatchdogLastHeartbeat = 0;
volatile uint8_t secondaryWatchdogMissCount = 0;

uint8_t simulationInputLength = 0;
uint8_t buzzerPatternIndex = 0;
uint8_t activeAlarmPattern = ALARM_PATTERN_NONE;
uint8_t activeBuzzerPatternLength = 0;
uint8_t indicatorPatternIndex = 0;
uint8_t activeIndicatorPatternId = INDICATOR_PATTERN_IDLE;
uint8_t activeIndicatorPatternLength = 0;
uint8_t lamp1PatternIndex = 0;
uint8_t lamp2PatternIndex = 0;
uint8_t consecutiveI2cFailCount1 = 0;
uint8_t consecutiveI2cFailCount2 = 0;
uint8_t consecutiveI2cRecoveryAttempts1 = 0;
uint8_t consecutiveI2cRecoveryAttempts2 = 0;

const unsigned long *activeBuzzerPattern = nullptr;
const unsigned long *activeIndicatorPattern = nullptr;
unsigned long warningThresholds[WARN_STAGE_COUNT] = {
  DEFAULT_WARN_THRESHOLD_1_MS,
  DEFAULT_WARN_THRESHOLD_2_MS,
  DEFAULT_WARN_THRESHOLD_3_MS,
  DEFAULT_WARN_THRESHOLD_4_MS,
  DEFAULT_WARN_THRESHOLD_5_MS,
};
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
const unsigned long buzzerPatternAll[BUZZER_PATTERN_ALL_LEN] = {
  150UL,
  100UL,
  150UL,
  100UL,
  150UL,
  300UL,
  150UL,
  100UL,
  150UL,
  100UL,
  150UL,
  300UL,
  150UL,
  100UL,
  150UL,
  100UL,
  150UL,
  800UL,
};
const unsigned long buzzerPatternWarn1[BUZZER_PATTERN_WARN_1_LEN] = {
  WARN_BEEP_ON_MS,
  WARN_BEEP_END_GAP_MS,
};
const unsigned long buzzerPatternWarn2[BUZZER_PATTERN_WARN_2_LEN] = {
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_END_GAP_MS,
};
const unsigned long buzzerPatternWarn3[BUZZER_PATTERN_WARN_3_LEN] = {
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_END_GAP_MS,
};
const unsigned long buzzerPatternWarn4[BUZZER_PATTERN_WARN_4_LEN] = {
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_END_GAP_MS,
};
const unsigned long buzzerPatternWarn5[BUZZER_PATTERN_WARN_5_LEN] = {
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_OFF_MS,
  WARN_BEEP_ON_MS,
  WARN_BEEP_END_GAP_MS,
};
const unsigned long *warningPatterns[WARN_STAGE_COUNT] = {
  buzzerPatternWarn1,
  buzzerPatternWarn2,
  buzzerPatternWarn3,
  buzzerPatternWarn4,
  buzzerPatternWarn5,
};
const uint8_t warningPatternLengths[WARN_STAGE_COUNT] = {
  BUZZER_PATTERN_WARN_1_LEN,
  BUZZER_PATTERN_WARN_2_LEN,
  BUZZER_PATTERN_WARN_3_LEN,
  BUZZER_PATTERN_WARN_4_LEN,
  BUZZER_PATTERN_WARN_5_LEN,
};
const unsigned long indicatorPatternS1[INDICATOR_PATTERN_S1_LEN] = {
  INDICATOR_ON_MS,
  INDICATOR_OFF_MS,
};
const unsigned long indicatorPatternS2[INDICATOR_PATTERN_S2_LEN] = {
  INDICATOR_ON_MS,
  INDICATOR_DOUBLE_OFF_MS,
  INDICATOR_ON_MS,
  INDICATOR_END_GAP_MS,
};

void setup() {
  initPowerProtection();
  Serial.begin(SERIAL_BAUD);
#if USE_DUMMY_DHT
  randomSeed(esp_random());
#endif
  initConfig();
  initWatchdogs();
#if ENABLE_WEB_SERVER && !SIMULATION_MODE
  initWebServer();
#endif
  initRelay();
  initAlarm();
#if SIMULATION_MODE
  initSimulation();
  distanceSensor1Ok = true;
  distanceSensor2Ok = true;
#else
  initDHT22();
#if USE_SOFTWARE_I2C
  distanceSensor1Ok = initVL53L0X(distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1);
  distanceSensor2Ok = initVL53L0X(distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2);
#else
  distanceSensor1Ok = initVL53L0X(distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1, 0);
  distanceSensor2Ok = initVL53L0X(distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2, 1);
#endif
#endif
  performPOST();
}

void loop() {
  feedWatchdogs();
  const unsigned long now = millis();
  bool shouldPrint = false;

#if SIMULATION_MODE
  if (processSimulation()) {
    shouldPrint = true;
  }
#else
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
#endif

  updateTrayAlarm(now);
  updateLamps(now);

#if SIMULATION_MODE
  if (now - lastSimulationStatusPrintedAt >= SIMULATION_STATUS_INTERVAL_MS) {
    shouldPrint = true;
  }
#endif

  if (shouldPrint) {
#if SIMULATION_MODE
    lastSimulationStatusPrintedAt = now;
#endif
    printSensorLine();
  }

  updateAlarm();
  updateIndicator();
  feedWatchdogs();
}
