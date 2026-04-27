void initAlarm() {
  alarmActive = false;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = 0;
  setBuzzer(false);
}

void startAlarm() {
  if (alarmActive) {
    return;
  }

  alarmActive = true;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = millis();
  setBuzzer(true);
}

void stopAlarm() {
  if (!alarmActive) {
    return;
  }

  alarmActive = false;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = 0;
  setBuzzer(false);
}

void updateAlarm() {
  if (!alarmActive) {
    return;
  }

  const unsigned long now = millis();

  if (now - buzzerStepStartedAt < buzzerPattern[buzzerPatternIndex]) {
    return;
  }

  buzzerPatternIndex = (buzzerPatternIndex + 1) % BUZZER_PATTERN_LEN;
  buzzerStepStartedAt = now;
  setBuzzer((buzzerPatternIndex % 2) == 0);
}

bool isAlarmActive() {
  return alarmActive;
}
