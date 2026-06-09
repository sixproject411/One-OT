void IRAM_ATTR onPortalButtonIsr() {
  unsigned long now = millis();
  if (now - lastPortalIsrMs < PORTAL_ISR_DEBOUNCE_MS) {
    return;
  }
  lastPortalIsrMs = now;
  portalRequested = true;
}

bool readFeedbackRawState() {
  if (feedbackMode == FEEDBACK_MODE_ANALOG) {
    lastFeedbackAdc = analogRead(FEEDBACK_ANALOG_PIN);
    return lastFeedbackAdc > feedbackThreshold;
  }

  lastFeedbackAdc = 0;
  return digitalRead(FEEDBACK_PIN) == FEEDBACK_ACTIVE_LEVEL;
}

void initHardware() {
  pinMode(FEEDBACK_PIN, INPUT_PULLUP);
  pinMode(FEEDBACK_ANALOG_PIN, INPUT);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(WIFI_LED_PIN, OUTPUT);
  pinMode(PORTAL_BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PORTAL_BUTTON_PIN), onPortalButtonIsr, FALLING);
  digitalWrite(RELAY_PIN, RELAY_OFF_LEVEL);
  digitalWrite(WIFI_LED_PIN, WIFI_LED_OFF_LEVEL);
  rawFeedbackState = readFeedbackRawState();
  debouncedFeedbackState = rawFeedbackState;
  feedbackOn = debouncedFeedbackState;
  lastRawChangeMs = millis();
  lastFeedbackChangeMs = lastRawChangeMs;
}

void setRelayState(bool shouldTurnOn) {
  isRelayOn = shouldTurnOn;
  digitalWrite(RELAY_PIN, isRelayOn ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
}

void startRelayPulse() {
  setRelayState(true);
  relayOffAt = millis() + relayPulseMs;
}

void handleRelayPulse() {
  if (!isRelayOn) {
    return;
  }

  if (millis() >= relayOffAt) {
    setRelayState(false);
  }
}

void updateWifiIndicator() {
  bool isConnected = wifiManager.isWiFiConnected() && wifiManager.isInternetConnected();
  digitalWrite(WIFI_LED_PIN, isConnected ? WIFI_LED_ON_LEVEL : WIFI_LED_OFF_LEVEL);
}

void updateFeedback() {
  bool rawState = readFeedbackRawState();
  unsigned long now = millis();

  if (rawState != rawFeedbackState) {
    rawFeedbackState = rawState;
    lastRawChangeMs = now;
  }

  if (now - lastRawChangeMs >= FEEDBACK_DEBOUNCE_MS) {
    if (debouncedFeedbackState != rawFeedbackState) {
      debouncedFeedbackState = rawFeedbackState;
      feedbackOn = debouncedFeedbackState;
      lastFeedbackChangeMs = now;
      blinkToggleCount++;

      if (blinkWindowStartMs == 0) {
        blinkWindowStartMs = now;
        blinkToggleCount = 1;
      }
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
    Serial.print(F("ON"));
  } else if (feedbackState == FEEDBACK_OFF) {
    Serial.print(F("OFF"));
  } else {
    Serial.print(F("ERROR"));
  }

  Serial.print(F(" | raw: "));
  Serial.print(rawFeedbackState ? 1 : 0);
  Serial.print(F(" | toggles: "));
  Serial.print(blinkToggleCount);
  Serial.print(F(" | mode: "));
  Serial.print(feedbackMode == FEEDBACK_MODE_ANALOG ? F("analog") : F("digital"));
  Serial.print(F(" | threshold: "));
  Serial.print(feedbackThreshold);
  Serial.print(F(" | pulse: "));
  Serial.print(relayPulseMs);
  Serial.print(F(" | adc: "));
  Serial.print(lastFeedbackAdc);
  Serial.print(F(" | last: "));
  Serial.print(now - lastFeedbackChangeMs);
  Serial.println(F("ms"));
}
