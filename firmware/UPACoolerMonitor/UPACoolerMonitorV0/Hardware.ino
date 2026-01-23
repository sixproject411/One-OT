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

void toggleRelayState() {
  setRelayState(!isRelayOn);
}

void onButtonPressed() {
  toggleRelayState();
}

void updateFeedback() {
  feedbackOn = digitalRead(FEEDBACK_PIN) == FEEDBACK_ACTIVE_LEVEL;
}

void logStatusIfNeeded() {
  unsigned long now = millis();
  if (now - lastStatusLog < STATUS_LOG_INTERVAL_MS) {
    return;
  }

  lastStatusLog = now;
  Serial.print(F("Relay: "));
  Serial.print(isRelayOn ? F("ON") : F("OFF"));
  Serial.print(F(" | Feedback: "));
  Serial.println(feedbackOn ? F("ON") : F("OFF"));
}
