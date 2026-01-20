#include <EasyButton.h>
#include <WiFiManager.h>
#include "Config.h"

const unsigned long MILESTONES[NUM_LEVELS] = {
  LEVEL_1_MS, LEVEL_2_MS, LEVEL_3_MS, LEVEL_4_MS, LEVEL_5_MS,
  LEVEL_6_MS, LEVEL_7_MS, LEVEL_8_MS, LEVEL_9_MS, LEVEL_10_MS,
  LEVEL_11_MS, LEVEL_12_MS, LEVEL_13_MS, LEVEL_14_MS, LEVEL_15_MS
};

EasyButton sensor(SENSOR_PIN, 50, true, true);

uint8_t currentLevel = 0;
bool continuousMode = false;
bool isBeeping = false;
uint8_t beepsRemaining = 0;
bool buzzerState = false;
unsigned long lastBeepTime = 0;

void setup() {
  Serial.begin(SERIAL_BAUD);
  sensor.begin();
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  initWiFi();

  Serial.print(F("TrayWatcher V2.0 | "));
  Serial.println(F(MODE_NAME));
  Serial.println(F("Ready!"));
}

void loop() {
  updateWiFi();
  sensor.read();

  if (sensor.isReleased()) {
    resetAlarmSystem();
    return;
  }

  if (!continuousMode) {
    checkAlarmMilestones();
  }

  updateBeepPattern();
}
