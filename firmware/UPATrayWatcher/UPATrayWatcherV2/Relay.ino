void initRelay() {
  pinMode(PIN_RELAY_BUZZER, OUTPUT);
  pinMode(PIN_RELAY_SPARE, OUTPUT);
  digitalWrite(PIN_RELAY_BUZZER, RELAY_INACTIVE_LEVEL);
  digitalWrite(PIN_RELAY_SPARE, RELAY_INACTIVE_LEVEL);
  stopIndicator();
}

void setBuzzer(bool on) {
  digitalWrite(PIN_RELAY_BUZZER, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setSpareRelay(bool on) {
  digitalWrite(PIN_RELAY_SPARE, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void stopIndicator() {
#if !INDICATOR_ENABLED
  setSpareRelay(false);
  return;
#endif

  activeIndicatorPatternId = INDICATOR_PATTERN_IDLE;
  activeIndicatorPattern = nullptr;
  activeIndicatorPatternLength = 0;
  indicatorPatternIndex = 0;
  indicatorStepStartedAt = 0;
  setSpareRelay(false);
}

void startIndicatorPattern(const unsigned long *pattern, uint8_t patternLength, uint8_t patternId) {
#if !INDICATOR_ENABLED
  setSpareRelay(false);
  return;
#endif

  if (activeIndicatorPatternId == patternId) {
    return;
  }

  activeIndicatorPatternId = patternId;
  activeIndicatorPattern = pattern;
  activeIndicatorPatternLength = patternLength;
  indicatorPatternIndex = 0;
  indicatorStepStartedAt = millis();
  setSpareRelay(true);
}

void updateIndicator() {
#if !INDICATOR_ENABLED
  setSpareRelay(false);
  return;
#endif

  if (slotS2Occupied) {
    startIndicatorPattern(indicatorPatternS2, INDICATOR_PATTERN_S2_LEN, INDICATOR_PATTERN_S2);
  } else if (slotS1Occupied) {
    startIndicatorPattern(indicatorPatternS1, INDICATOR_PATTERN_S1_LEN, INDICATOR_PATTERN_S1);
  } else {
    stopIndicator();
    return;
  }

  if (activeIndicatorPattern == nullptr || activeIndicatorPatternLength == 0) {
    return;
  }

  const unsigned long now = millis();

  if (now - indicatorStepStartedAt < activeIndicatorPattern[indicatorPatternIndex]) {
    return;
  }

  indicatorPatternIndex = (indicatorPatternIndex + 1) % activeIndicatorPatternLength;
  indicatorStepStartedAt = now;
  setSpareRelay((indicatorPatternIndex % 2) == 0);
}
