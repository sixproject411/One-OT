unsigned long buzzerStepStartedAt = 0;
unsigned long pendingTransferTrayStartedAt = 0;
unsigned long pendingTransferCreatedAt = 0;
unsigned long sensor1DebounceStartedAt = 0;
unsigned long sensor2DebounceStartedAt = 0;

bool sensor1RawDetected = false;
bool sensor2RawDetected = false;
bool sensor1CandidateDetected = false;
bool sensor2CandidateDetected = false;
bool sensor1Debouncing = false;
bool sensor2Debouncing = false;
bool previousSensor1Detected = false;
bool previousSensor2Detected = false;
bool alarmOneShot = false;
bool pendingTransferActive = false;
bool slotS1WarningFired[WARN_STAGE_COUNT] = { false, false, false, false, false };
bool slotS2WarningFired[WARN_STAGE_COUNT] = { false, false, false, false, false };
bool pendingTransferWarningFired[WARN_STAGE_COUNT] = { false, false, false, false, false };

uint8_t buzzerPatternIndex = 0;
uint8_t activeBuzzerPatternLength = 0;

const unsigned long *activeBuzzerPattern = nullptr;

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

void initAlarm() {
  alarmActive = false;
  alarmOneShot = false;
  activeAlarmPattern = ALARM_PATTERN_NONE;
  activeBuzzerPattern = nullptr;
  activeBuzzerPatternLength = 0;
  buzzerPatternIndex = 0;
  buzzerStepStartedAt = 0;
  sensor1RawDetected = false;
  sensor2RawDetected = false;
  sensor1StableDetected = false;
  sensor2StableDetected = false;
  sensor1CandidateDetected = false;
  sensor2CandidateDetected = false;
  sensor1Debouncing = false;
  sensor2Debouncing = false;
  sensor1DebounceStartedAt = 0;
  sensor2DebounceStartedAt = 0;
  previousSensor1Detected = false;
  previousSensor2Detected = false;
  slotS1Occupied = false;
  slotS2Occupied = false;
  slotS1StartedAt = 0;
  slotS2StartedAt = 0;
  pendingTransferActive = false;
  pendingTransferTrayStartedAt = 0;
  pendingTransferCreatedAt = 0;
  resetWarningFlags(slotS1WarningFired);
  resetWarningFlags(slotS2WarningFired);
  resetWarningFlags(pendingTransferWarningFired);
  setBuzzer(false);
}

void startAlarm(const unsigned long *pattern, uint8_t patternLength, uint8_t patternId, bool oneShot) {
  if (alarmActive && activeAlarmPattern == patternId) {
    return;
  }

  alarmActive = true;
  alarmOneShot = oneShot;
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
  alarmOneShot = false;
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

  if (buzzerPatternIndex + 1 >= activeBuzzerPatternLength) {
    if (alarmOneShot) {
      stopAlarm();
      return;
    }

    buzzerPatternIndex = 0;
  } else {
    buzzerPatternIndex++;
  }

  buzzerStepStartedAt = now;
  setBuzzer((buzzerPatternIndex % 2) == 0);
}

void performPOST() {
  const uint8_t beepCount = distanceSensor1Ok && distanceSensor2Ok ? 1 : 3;

  Serial.print("POST: ");

  if (beepCount == 1) {
    Serial.println("OK");
  } else {
    Serial.println("FAIL");
  }

  for (uint8_t index = 0; index < beepCount; index++) {
    setBuzzer(true);
    delay(POST_BEEP_ON_MS);
    setBuzzer(false);

    if (index + 1 < beepCount) {
      delay(POST_BEEP_OFF_MS);
    }
  }

  delay(POST_GAP_MS);
}

bool isAlarmActive() {
  return alarmActive;
}

bool isSensor1Detected() {
  return sensor1StableDetected;
}

bool isSensor2Detected() {
  return sensor2StableDetected;
}

void resetWarningFlags(bool warningFired[]) {
  for (uint8_t index = 0; index < WARN_STAGE_COUNT; index++) {
    warningFired[index] = false;
  }
}

void copyWarningFlags(bool targetWarningFired[], const bool sourceWarningFired[]) {
  for (uint8_t index = 0; index < WARN_STAGE_COUNT; index++) {
    targetWarningFired[index] = sourceWarningFired[index];
  }
}

void prefillExpiredWarnings(bool warningFired[], unsigned long startedAt, unsigned long now) {
  const unsigned long elapsed = now - startedAt;

  for (uint8_t index = 0; index < WARN_STAGE_COUNT; index++) {
    if (elapsed >= warningThresholds[index]) {
      warningFired[index] = true;
    }
  }
}

void clearPendingTransfer() {
  pendingTransferActive = false;
  pendingTransferTrayStartedAt = 0;
  pendingTransferCreatedAt = 0;
  resetWarningFlags(pendingTransferWarningFired);
}

bool isPendingTransferValid(unsigned long now) {
  return pendingTransferActive && now - pendingTransferCreatedAt <= TRAY_TRANSFER_GRACE_MS;
}

void startPendingTransfer(unsigned long trayStartedAt, const bool warningFired[], unsigned long now) {
  pendingTransferActive = true;
  pendingTransferTrayStartedAt = trayStartedAt;
  pendingTransferCreatedAt = now;
  copyWarningFlags(pendingTransferWarningFired, warningFired);
}

bool tryFireWarning(bool occupied, unsigned long startedAt, bool enabled, bool warningFired[], unsigned long now) {
  if (!enabled || !occupied || alarmActive) {
    return false;
  }

  const unsigned long elapsed = now - startedAt;

  for (uint8_t index = 0; index < WARN_STAGE_COUNT; index++) {
    if (!warningFired[index] && elapsed >= warningThresholds[index]) {
      warningFired[index] = true;
      startAlarm(warningPatterns[index], warningPatternLengths[index], ALARM_PATTERN_WARN, true);
      return true;
    }
  }

  return false;
}

void updateDebouncedSensor(bool rawDetected, bool &stableDetected, bool &candidateDetected, bool &debouncing, unsigned long &debounceStartedAt, unsigned long now) {
  if (rawDetected == stableDetected) {
    debouncing = false;
    candidateDetected = rawDetected;
    debounceStartedAt = 0;
    return;
  }

  if (!debouncing || rawDetected != candidateDetected) {
    debouncing = true;
    candidateDetected = rawDetected;
    debounceStartedAt = now;
    return;
  }

  if (now - debounceStartedAt >= SENSOR_DEBOUNCE_MS) {
    stableDetected = candidateDetected;
    debouncing = false;
    debounceStartedAt = 0;
  }
}

bool shouldKeepTrayDetectedOnFault(bool slotOccupied, bool stableDetected, unsigned long faultStartedAt, unsigned long now) {
  if (!(slotOccupied || stableDetected) || faultStartedAt == 0) {
    return false;
  }

  return now - faultStartedAt <= SENSOR_FAULT_HOLD_MS;
}

bool getRawTrayDetected(
  bool sensorOk,
  bool readOk,
  bool timedOut,
  bool outOfRange,
  uint16_t distanceMm,
  bool slotOccupied,
  bool stableDetected,
  unsigned long faultStartedAt,
  unsigned long now) {
  if (sensorOk && readOk && !timedOut && !outOfRange) {
    return distanceMm < TRAY_DETECT_THRESHOLD_MM;
  }

  if (sensorOk && !timedOut && outOfRange) {
    return false;
  }

  return shouldKeepTrayDetectedOnFault(slotOccupied, stableDetected, faultStartedAt, now);
}

void updateDebouncedSensors(unsigned long now) {
  sensor1RawDetected = getRawTrayDetected(
    distanceSensor1Ok,
    distance1ReadOk,
    distance1TimedOut,
    distance1OutOfRange,
    currentDistance1Mm,
    slotS1Occupied,
    sensor1StableDetected,
    sensor1FaultStartedAt,
    now);
  sensor2RawDetected = getRawTrayDetected(
    distanceSensor2Ok,
    distance2ReadOk,
    distance2TimedOut,
    distance2OutOfRange,
    currentDistance2Mm,
    slotS2Occupied,
    sensor2StableDetected,
    sensor2FaultStartedAt,
    now);

  updateDebouncedSensor(sensor1RawDetected, sensor1StableDetected, sensor1CandidateDetected, sensor1Debouncing, sensor1DebounceStartedAt, now);
  updateDebouncedSensor(sensor2RawDetected, sensor2StableDetected, sensor2CandidateDetected, sensor2Debouncing, sensor2DebounceStartedAt, now);
}

void updateTraySlots(unsigned long now) {
  updateDebouncedSensors(now);

  if (pendingTransferActive && !isPendingTransferValid(now)) {
    clearPendingTransfer();
  }

  const bool sensor1Detected = isSensor1Detected();
  const bool sensor2Detected = isSensor2Detected();

  if (sensor1Detected && !previousSensor1Detected) {
    clearPendingTransfer();
    slotS1Occupied = true;
    slotS1StartedAt = now;
    resetWarningFlags(slotS1WarningFired);
  }

  if (sensor2Detected && !previousSensor2Detected && !slotS2Occupied) {
    const bool bothSensorsNewlyDetected = sensor1Detected && !previousSensor1Detected;

    if (isPendingTransferValid(now)) {
      slotS2Occupied = true;
      slotS2StartedAt = pendingTransferTrayStartedAt;
      copyWarningFlags(slotS2WarningFired, pendingTransferWarningFired);
      prefillExpiredWarnings(slotS2WarningFired, slotS2StartedAt, now);
      clearPendingTransfer();
    } else if (bothSensorsNewlyDetected || !slotS1Occupied) {
      slotS2Occupied = true;
      slotS2StartedAt = now;
      resetWarningFlags(slotS2WarningFired);
    } else {
      slotS2Occupied = true;
      slotS2StartedAt = now;
      resetWarningFlags(slotS2WarningFired);
    }
  }

  if (!sensor1Detected && previousSensor1Detected) {
    if (sensor2Detected && slotS1Occupied && !slotS2Occupied) {
      slotS2Occupied = true;
      slotS2StartedAt = slotS1StartedAt;
      copyWarningFlags(slotS2WarningFired, slotS1WarningFired);
      prefillExpiredWarnings(slotS2WarningFired, slotS2StartedAt, now);
      clearPendingTransfer();
    } else if (slotS1Occupied && slotS2Occupied && now - slotS2StartedAt <= TRAY_TRANSFER_GRACE_MS) {
      slotS2StartedAt = slotS1StartedAt;
      copyWarningFlags(slotS2WarningFired, slotS1WarningFired);
      prefillExpiredWarnings(slotS2WarningFired, slotS2StartedAt, now);
    } else if (slotS1Occupied && !slotS2Occupied) {
      startPendingTransfer(slotS1StartedAt, slotS1WarningFired, now);
    }

    slotS1Occupied = false;
    slotS1StartedAt = 0;
    resetWarningFlags(slotS1WarningFired);
  }

  if (!sensor2Detected && previousSensor2Detected) {
    slotS2Occupied = false;
    slotS2StartedAt = 0;
    resetWarningFlags(slotS2WarningFired);
  }

  previousSensor1Detected = sensor1Detected;
  previousSensor2Detected = sensor2Detected;
}

void updateTrayAlarm(unsigned long now) {
  updateTraySlots(now);

  const bool slotS1TimedOut = slotS1Occupied && now - slotS1StartedAt >= trayHoldMs;
  const bool slotS2TimedOut = slotS2Occupied && now - slotS2StartedAt >= trayHoldMs;

  if (slotS1TimedOut && slotS2TimedOut) {
    startAlarm(buzzerPatternAll, BUZZER_PATTERN_ALL_LEN, ALARM_PATTERN_ALL, false);
  } else if (slotS2TimedOut) {
    startAlarm(buzzerPatternS2, BUZZER_PATTERN_S2_LEN, ALARM_PATTERN_S2, false);
  } else if (slotS1TimedOut) {
    startAlarm(buzzerPatternS1, BUZZER_PATTERN_S1_LEN, ALARM_PATTERN_S1, false);
  } else if (!tryFireWarning(slotS2Occupied, slotS2StartedAt, WARN_ENABLED_SLOT_S2, slotS2WarningFired, now) && !tryFireWarning(slotS1Occupied, slotS1StartedAt, WARN_ENABLED_SLOT_S1, slotS1WarningFired, now) && alarmActive && activeAlarmPattern != ALARM_PATTERN_WARN) {
    stopAlarm();
  }
}
