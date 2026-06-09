unsigned long indicatorStepStartedAt = 0;
unsigned long lamp1StepStartedAt = 0;
unsigned long lamp2StepStartedAt = 0;

bool lamp1Active = false;
bool lamp2Active = false;

uint8_t indicatorPatternIndex = 0;
uint8_t activeIndicatorPatternId = INDICATOR_PATTERN_IDLE;
uint8_t activeIndicatorPatternLength = 0;
uint8_t lamp1PatternIndex = 0;
uint8_t lamp2PatternIndex = 0;

const unsigned long *activeIndicatorPattern = nullptr;

const unsigned long indicatorPatternS1[INDICATOR_PATTERN_S1_LEN] = {
  INDICATOR_ON_MS,
  INDICATOR_OFF_MS,
};
const unsigned long indicatorPatternS2[INDICATOR_PATTERN_S2_LEN] = {
  INDICATOR_ON_MS,
  INDICATOR_DOUBLE_OFF_MS,
  INDICATOR_ON_MS,
  INDICATOR_END_GAP_MS,
};

void initRelay() {
  pinMode(PIN_RELAY_BUZZER, OUTPUT);
  pinMode(PIN_RELAY_INDICATOR, OUTPUT);
  pinMode(PIN_RELAY_LAMP_1, OUTPUT);
  pinMode(PIN_RELAY_LAMP_2, OUTPUT);
  digitalWrite(PIN_RELAY_BUZZER, RELAY_INACTIVE_LEVEL);
  digitalWrite(PIN_RELAY_INDICATOR, RELAY_INACTIVE_LEVEL);
  digitalWrite(PIN_RELAY_LAMP_1, RELAY_INACTIVE_LEVEL);
  digitalWrite(PIN_RELAY_LAMP_2, RELAY_INACTIVE_LEVEL);
  stopIndicator();
}

void setBuzzer(bool on) {
  if (on && millis() < mutedUntil) {
    digitalWrite(PIN_RELAY_BUZZER, RELAY_INACTIVE_LEVEL);
    return;
  }
  digitalWrite(PIN_RELAY_BUZZER, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setBuzzerForced(bool on) {
  digitalWrite(PIN_RELAY_BUZZER, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setIndicatorRelay(bool on) {
  if (on && millis() < mutedUntil) {
    digitalWrite(PIN_RELAY_INDICATOR, RELAY_INACTIVE_LEVEL);
    return;
  }
  digitalWrite(PIN_RELAY_INDICATOR, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setIndicatorRelayForced(bool on) {
  digitalWrite(PIN_RELAY_INDICATOR, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setRelayLamp1(bool on) {
  if (on && millis() < mutedUntil) {
    digitalWrite(PIN_RELAY_LAMP_1, RELAY_INACTIVE_LEVEL);
    return;
  }
  digitalWrite(PIN_RELAY_LAMP_1, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setRelayLamp1Forced(bool on) {
  digitalWrite(PIN_RELAY_LAMP_1, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setRelayLamp2(bool on) {
  if (on && millis() < mutedUntil) {
    digitalWrite(PIN_RELAY_LAMP_2, RELAY_INACTIVE_LEVEL);
    return;
  }
  digitalWrite(PIN_RELAY_LAMP_2, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void setRelayLamp2Forced(bool on) {
  digitalWrite(PIN_RELAY_LAMP_2, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}

void stopLamp1() {
  lamp1Active = false;
  lamp1PatternIndex = 0;
  lamp1StepStartedAt = 0;
  setRelayLamp1(false);
}

void stopLamp2() {
  lamp2Active = false;
  lamp2PatternIndex = 0;
  lamp2StepStartedAt = 0;
  setRelayLamp2(false);
}

void updateLampPattern(bool &active, uint8_t &patternIndex, unsigned long &stepStartedAt, const unsigned long *pattern, uint8_t patternLength, void (*setRelay)(bool), unsigned long now) {
  if (!active) {
    active = true;
    patternIndex = 0;
    stepStartedAt = now;
    setRelay(true);
    return;
  }

  if (now - stepStartedAt < pattern[patternIndex]) {
    return;
  }

  patternIndex = (patternIndex + 1) % patternLength;
  stepStartedAt = now;
  setRelay((patternIndex % 2) == 0);
}

void updateLamps(unsigned long now) {
  const bool slotS1TimedOut = slotS1Occupied && now - slotS1StartedAt >= trayHoldMs;
  const bool slotS2TimedOut = slotS2Occupied && now - slotS2StartedAt >= trayHoldMs;

  if (slotS1TimedOut) {
    updateLampPattern(lamp1Active, lamp1PatternIndex, lamp1StepStartedAt, buzzerPatternS1, BUZZER_PATTERN_S1_LEN, setRelayLamp1, now);
  } else if (lamp1Active) {
    stopLamp1();
  } else {
    setRelayLamp1(false);
  }

  if (slotS2TimedOut) {
    updateLampPattern(lamp2Active, lamp2PatternIndex, lamp2StepStartedAt, buzzerPatternS2, BUZZER_PATTERN_S2_LEN, setRelayLamp2, now);
  } else if (lamp2Active) {
    stopLamp2();
  } else {
    setRelayLamp2(false);
  }
}

void stopIndicator() {
#if !INDICATOR_ENABLED
  setIndicatorRelay(false);
  return;
#endif

  activeIndicatorPatternId = INDICATOR_PATTERN_IDLE;
  activeIndicatorPattern = nullptr;
  activeIndicatorPatternLength = 0;
  indicatorPatternIndex = 0;
  indicatorStepStartedAt = 0;
  setIndicatorRelay(false);
}

void startIndicatorPattern(const unsigned long *pattern, uint8_t patternLength, uint8_t patternId) {
#if !INDICATOR_ENABLED
  setIndicatorRelay(false);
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
  setIndicatorRelay(true);
}

void updateIndicator() {
#if !INDICATOR_ENABLED
  setIndicatorRelay(false);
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
  setIndicatorRelay((indicatorPatternIndex % 2) == 0);
}
