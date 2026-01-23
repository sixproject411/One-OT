void initHardware() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(FEEDBACK_PIN, INPUT);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF_LEVEL);
}

void setRelayState(bool shouldTurnOn) {
  isRelayOn = shouldTurnOn;
  digitalWrite(RELAY_PIN, isRelayOn ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
}

void onButtonPressed() {
  startRelayPulse();
}

void startRelayPulse() {
  setRelayState(true);
  relayOffAt = millis() + RELAY_PULSE_MS;
}

void handleRelayPulse() {
  if (!isRelayOn) {
    return;
  }

  if (millis() >= relayOffAt) {
    setRelayState(false);
  }
}

void updateFeedback() {
  bool rawState = digitalRead(FEEDBACK_PIN) == FEEDBACK_ACTIVE_LEVEL;
  unsigned long now = millis();

  if (rawState != feedbackOn) {
    feedbackOn = rawState;
    lastFeedbackChangeMs = now;
    blinkToggleCount++;

    if (blinkWindowStartMs == 0) {
      blinkWindowStartMs = now;
      blinkToggleCount = 1;
    }
  }

  if (blinkWindowStartMs != 0 && now - blinkWindowStartMs > FEEDBACK_BLINK_WINDOW_MS) {
    blinkWindowStartMs = 0;
    blinkToggleCount = 0;
  }

  if (blinkToggleCount >= FEEDBACK_BLINK_TOGGLES) {
    feedbackState = FEEDBACK_ERROR;
  } else if (now - lastFeedbackChangeMs >= FEEDBACK_STABLE_MS) {
    feedbackState = feedbackOn ? FEEDBACK_ON : FEEDBACK_OFF;
  }
}

void logStatusIfNeeded() {
  unsigned long now = millis();
  if (now - lastStatusLog < STATUS_LOG_INTERVAL_MS) {
    return;
  }

  lastStatusLog = now;
  Serial.print(F("AC: "));
  if (feedbackState == FEEDBACK_ON) {
    Serial.println(F("ON"));
    return;
  }

  if (feedbackState == FEEDBACK_OFF) {
    Serial.println(F("OFF"));
    return;
  }

  Serial.println(F("ERROR"));
}
