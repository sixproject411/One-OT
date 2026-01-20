void checkAlarmMilestones() {
  for (uint8_t level = currentLevel; level < NUM_LEVELS; level++) {
    if (sensor.pressedFor(MILESTONES[level])) {
      uint8_t newLevel = level + 1;

      if (newLevel != currentLevel) {
        triggerAlarmLevel(newLevel);
      }
    } else {
      break;
    }
  }
}

void triggerAlarmLevel(uint8_t level) {
  currentLevel = level;

  Serial.print(F("MILESTONE "));
  Serial.print(level);
  Serial.print(F(" reached | Elapsed: "));
  Serial.print(MILESTONES[level - 1] / 1000);
  Serial.println(F("s"));

  if (level >= 15) {
    Serial.println(F("CONTINUOUS ALARM MODE"));

    continuousMode = true;
    startContinuousAlarm();
  } else {
    startBeepPattern(level);
  }
}

void startBeepPattern(uint8_t numBeeps) {
  Serial.print(F("Playing "));
  Serial.print(numBeeps);
  Serial.println(F(" beep(s)"));

  beepsRemaining = numBeeps;
  isBeeping = true;
  buzzerState = true;
  setBuzzer(true);
  lastBeepTime = millis();
}

void startContinuousAlarm() {
  isBeeping = true;
  buzzerState = true;
  setBuzzer(true);
  lastBeepTime = millis();
}

void updateBeepPattern() {
  if (!isBeeping) return;

  unsigned long currentMillis = millis();
  unsigned long interval;

  if (continuousMode) {
    interval = CONTINUOUS_BEEP_MS;

    if (currentMillis - lastBeepTime >= interval) {
      lastBeepTime = currentMillis;
      buzzerState = !buzzerState;
      setBuzzer(buzzerState);
    }
  } else {
    interval = buzzerState ? FAST_BEEP_ON_MS : FAST_BEEP_OFF_MS;

    if (currentMillis - lastBeepTime >= interval) {
      lastBeepTime = currentMillis;

      if (buzzerState) {
        buzzerState = false;
        setBuzzer(false);
        beepsRemaining--;

        if (beepsRemaining == 0) {
          isBeeping = false;

          Serial.println(F("Beep pattern complete"));
        }
      } else {
        if (beepsRemaining > 0) {
          buzzerState = true;
          setBuzzer(true);
        }
      }
    }
  }
}

void resetAlarmSystem() {
  if (currentLevel > 0) {
    Serial.println(F("Sensor released - RESET"));
    Serial.println();
  }

  currentLevel = 0;
  continuousMode = false;
  isBeeping = false;
  beepsRemaining = 0;
  buzzerState = false;
  setBuzzer(false);
}
