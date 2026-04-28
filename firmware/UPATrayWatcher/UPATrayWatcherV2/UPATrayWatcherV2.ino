#include <Wire.h>
#include <DHT.h>
#include <VL53L0X.h>

#include "Config.h"

DHT dht(PIN_DHT, DHT_TYPE);
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;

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
bool temperatureReadOk = false;
bool humidityReadOk = false;

unsigned long lastDHTReadAt = 0;
unsigned long lastDistanceReadAt = 0;
unsigned long lastSimulationStatusPrintedAt = 0;
unsigned long buzzerStepStartedAt = 0;
unsigned long slotS1StartedAt = 0;
unsigned long slotS2StartedAt = 0;
unsigned long sensor1DebounceStartedAt = 0;
unsigned long sensor2DebounceStartedAt = 0;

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

uint8_t simulationInputLength = 0;
uint8_t buzzerPatternIndex = 0;
uint8_t activeAlarmPattern = ALARM_PATTERN_NONE;
uint8_t activeBuzzerPatternLength = 0;

const unsigned long *activeBuzzerPattern = nullptr;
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

void setup() {
  Serial.begin(SERIAL_BAUD);
  initRelay();
  initAlarm();
#if SIMULATION_MODE
  initSimulation();
  distanceSensor1Ok = true;
  distanceSensor2Ok = true;
#else
  initDHT22();
  distanceSensor1Ok = initVL53L0X(distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1);
  distanceSensor2Ok = initVL53L0X(distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2);
#endif
}

void loop() {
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
    distance1TimedOut = false;
    distance2TimedOut = false;

    if (distanceSensor1Ok) {
      distance1ReadOk = readVL53L0X(distanceSensor1, currentDistance1Mm);
      distance1TimedOut = !distance1ReadOk;
    } else {
      distance1ReadOk = false;
    }

    if (distanceSensor2Ok) {
      distance2ReadOk = readVL53L0X(distanceSensor2, currentDistance2Mm);
      distance2TimedOut = !distance2ReadOk;
    } else {
      distance2ReadOk = false;
    }

    shouldPrint = true;
  }
#endif

  updateTrayAlarm(now);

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
}
