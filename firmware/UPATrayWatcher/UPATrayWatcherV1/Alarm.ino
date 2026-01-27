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

  Serial.print(F("LVL "));
  Serial.print(level);
  Serial.print(F(" | "));
  Serial.print(MILESTONES[level - 1] / MS_PER_SEC);
  Serial.println(F("s"));

  if (level >= NUM_LEVELS) {
    Serial.println(F("CONTINUOUS MODE"));
    continuousMode = true;
    if (!historySent && !historyPending) {
      historyPending = true;
      historyPendingLevel = level;
    }
    startContinuousAlarm();
  } else {
    startBeepPattern(level);
  }
}

void startBeepPattern(uint8_t numBeeps) {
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
    Serial.println(F("RESET"));
  }

  currentLevel = 0;
  continuousMode = false;
  historySent = false;
  historyPending = false;
  historyPendingLevel = 0;
  isBeeping = false;
  beepsRemaining = 0;
  buzzerState = false;
  setBuzzer(false);
}
