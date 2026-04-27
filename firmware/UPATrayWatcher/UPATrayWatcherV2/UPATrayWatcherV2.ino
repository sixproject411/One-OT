#include <Wire.h>
#include <DHT.h>
#include <VL53L0X.h>

#include "Config.h"

DHT dht(DHT_PIN, DHT_TYPE);
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;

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

unsigned long lastDHTReadAt = 0;
unsigned long lastDistanceReadAt = 0;
unsigned long trayDetectedSince = 0;
unsigned long buzzerStepStartedAt = 0;

bool trayDetectionActive = false;
bool alarmActive = false;

uint8_t buzzerPatternIndex = 0;

const unsigned long buzzerPattern[BUZZER_PATTERN_LEN] = {
  BUZZER_PATTERN_ON_1_MS,
  BUZZER_PATTERN_OFF_1_MS,
  BUZZER_PATTERN_ON_2_MS,
  BUZZER_PATTERN_OFF_2_MS,
  BUZZER_PATTERN_ON_3_MS,
  BUZZER_PATTERN_OFF_3_MS,
};

void printSensorLine() {
  if (dhtReadOk) {
    Serial.print("Temp: ");
    Serial.print(currentTemperature, 1);
    Serial.print("*c| Hum: ");
    Serial.print(currentHumidity, 1);
  } else {
    Serial.print("Temp: ERROR| Hum: ERROR");
  }

  Serial.print("| distance1: ");

  if (!distanceSensor1Ok) {
    Serial.print("ERROR");
  } else if (distance1TimedOut) {
    Serial.print("TIMEOUT");
  } else if (distance1ReadOk) {
    Serial.print(currentDistance1Mm);
    Serial.print(" mm");
  } else {
    Serial.print("ERROR");
  }

  Serial.print("| distance2: ");

  if (!distanceSensor2Ok) {
    Serial.println("ERROR");
  } else if (distance2TimedOut) {
    Serial.println("TIMEOUT");
  } else if (distance2ReadOk) {
    Serial.print(currentDistance2Mm);
    Serial.println(" mm");
  } else {
    Serial.println("ERROR");
  }
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  initRelay();
  initAlarm();
  initDHT22();
  distanceSensor1Ok = initVL53L0X(distanceSensor1, I2C_A, SDA_1, SCL_1);
  distanceSensor2Ok = initVL53L0X(distanceSensor2, I2C_B, SDA_2, SCL_2);
}

bool isTrayDetected() {
  const bool sensor1Detected = distanceSensor1Ok && distance1ReadOk && currentDistance1Mm < TRAY_DETECT_THRESHOLD_MM;
  const bool sensor2Detected = distanceSensor2Ok && distance2ReadOk && currentDistance2Mm < TRAY_DETECT_THRESHOLD_MM;

  return sensor1Detected || sensor2Detected;
}

void updateTrayAlarm(unsigned long now) {
  if (isTrayDetected()) {
    if (!trayDetectionActive) {
      trayDetectionActive = true;
      trayDetectedSince = now;
    } else if (!isAlarmActive() && now - trayDetectedSince >= TRAY_HOLD_MS) {
      startAlarm();
    }
  } else {
    trayDetectionActive = false;
    trayDetectedSince = 0;
    stopAlarm();
  }
}

void loop() {
  const unsigned long now = millis();
  bool shouldPrint = false;

  if (now - lastDHTReadAt >= DHT_READ_INTERVAL_MS) {
    lastDHTReadAt = now;
    dhtReadOk = readDHT22(currentTemperature, currentHumidity);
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

  if (shouldPrint) {
    printSensorLine();
  }

  updateTrayAlarm(now);
  updateAlarm();
}
