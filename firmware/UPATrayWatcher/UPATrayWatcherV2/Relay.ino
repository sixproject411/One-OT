void initRelay() {
  pinMode(RELAY_PIN_BUZZER, OUTPUT);
  pinMode(RELAY_PIN_SPARE, OUTPUT);
  digitalWrite(RELAY_PIN_BUZZER, RELAY_INACTIVE_LEVEL);
  digitalWrite(RELAY_PIN_SPARE, RELAY_INACTIVE_LEVEL);
}

void setBuzzer(bool on) {
  digitalWrite(RELAY_PIN_BUZZER, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}
