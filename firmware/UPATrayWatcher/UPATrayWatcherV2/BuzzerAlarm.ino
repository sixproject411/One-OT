const unsigned long buzzerPattern[BUZZER_PATTERN_LEN] = {
  BUZZER_PATTERN_ON_1_MS,
  BUZZER_PATTERN_OFF_1_MS,
  BUZZER_PATTERN_ON_2_MS,
  BUZZER_PATTERN_OFF_2_MS,
  BUZZER_PATTERN_ON_3_MS,
  BUZZER_PATTERN_OFF_3_MS,
};

bool alarmActive = false;
uint8_t buzzerPatternIndex = 0;
unsigned long buzzerStepStartedAt = 0;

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
