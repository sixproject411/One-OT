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

#ifdef DEBUG_MODE
  Serial.println(F("===================================="));
  Serial.println(F("TrayWatcher V2.0 - Progressive Alarm"));
  Serial.print(F("MODE: "));
  Serial.println(F(MODE_NAME));
  Serial.println(F("===================================="));
  Serial.println(F("Alarm Levels:"));
  for (uint8_t i = 0; i < NUM_LEVELS; i++) {
    Serial.print(F("  Level "));
    Serial.print(i + 1);
    Serial.print(F(": "));
    Serial.print(MILESTONES[i] / 1000);
    Serial.print(F("s -> "));
    if (i < 14) {
      Serial.print(i + 1);
      Serial.println(F(" beep(s)"));
    } else {
      Serial.println(F("Continuous"));
    }
  }
  Serial.println(F("===================================="));
  Serial.println(F("Ready!"));
  Serial.println();
#endif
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
