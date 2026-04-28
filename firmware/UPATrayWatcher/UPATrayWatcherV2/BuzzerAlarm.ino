void initAlarm() {
  alarmActive = false;
  activeAlarmPattern = ALARM_PATTERN_NONE;
  activeBuzzerPattern = nullptr;
  activeBuzzerPatternLength = 0;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = 0;
  previousSensor1Detected = false;
  previousSensor2Detected = false;
  slotS1Occupied = false;
  slotS2Occupied = false;
  slotS1StartedAt = 0;
  slotS2StartedAt = 0;
  setBuzzer(false);
}

void startAlarm(const unsigned long *pattern, uint8_t patternLength, uint8_t patternId) {
  if (alarmActive && activeAlarmPattern == patternId) {
    return;
  }

  alarmActive = true;
  activeAlarmPattern = patternId;
  activeBuzzerPattern = pattern;
  activeBuzzerPatternLength = patternLength;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = millis();
  setBuzzer(true);
}

void stopAlarm() {
  if (!alarmActive) {
    return;
  }

  alarmActive = false;
  activeAlarmPattern = ALARM_PATTERN_NONE;
  activeBuzzerPattern = nullptr;
  activeBuzzerPatternLength = 0;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = 0;
  setBuzzer(false);
}

void updateAlarm() {
  if (!alarmActive || activeBuzzerPattern == nullptr || activeBuzzerPatternLength == 0) {
    return;
  }

  const unsigned long now = millis();

  if (now - buzzerStepStartedAt < activeBuzzerPattern[buzzerPatternIndex]) {
    return;
  }

  buzzerPatternIndex = (buzzerPatternIndex + 1) % activeBuzzerPatternLength;
  buzzerStepStartedAt = now;
  setBuzzer((buzzerPatternIndex % 2) == 0);
}

bool isAlarmActive() {
  return alarmActive;
}

bool isSensor1Detected() {
  return distanceSensor1Ok && distance1ReadOk && currentDistance1Mm < TRAY_DETECT_THRESHOLD_MM;
}

bool isSensor2Detected() {
  return distanceSensor2Ok && distance2ReadOk && currentDistance2Mm < TRAY_DETECT_THRESHOLD_MM;
}

void updateTraySlots(unsigned long now) {
  const bool sensor1Detected = isSensor1Detected();
  const bool sensor2Detected = isSensor2Detected();

  if (sensor1Detected && !previousSensor1Detected) {
    slotS1Occupied = true;
    slotS1StartedAt = now;
  }

  if (!sensor1Detected && previousSensor1Detected) {
    if (sensor2Detected && slotS1Occupied && !slotS2Occupied) {
      slotS2Occupied = true;
      slotS2StartedAt = slotS1StartedAt;
    }

    slotS1Occupied = false;
    slotS1StartedAt = 0;
  }

  if (!sensor2Detected && previousSensor2Detected) {
    slotS2Occupied = false;
    slotS2StartedAt = 0;
  }

  previousSensor1Detected = sensor1Detected;
  previousSensor2Detected = sensor2Detected;
}

void updateTrayAlarm(unsigned long now) {
  updateTraySlots(now);

  const bool slotS1TimedOut = slotS1Occupied && now - slotS1StartedAt >= TRAY_HOLD_MS;
  const bool slotS2TimedOut = slotS2Occupied && now - slotS2StartedAt >= TRAY_HOLD_MS;

  if (slotS1TimedOut && slotS2TimedOut) {
    startAlarm(buzzerPatternAll, BUZZER_PATTERN_ALL_LEN, ALARM_PATTERN_ALL);
  } else if (slotS2TimedOut) {
    startAlarm(buzzerPatternS2, BUZZER_PATTERN_S2_LEN, ALARM_PATTERN_S2);
  } else if (slotS1TimedOut) {
    startAlarm(buzzerPatternS1, BUZZER_PATTERN_S1_LEN, ALARM_PATTERN_S1);
  } else {
    stopAlarm();
  }
}
