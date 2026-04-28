void initRelay() {
  pinMode(PIN_RELAY_BUZZER, OUTPUT);
  pinMode(PIN_RELAY_SPARE, OUTPUT);
  digitalWrite(PIN_RELAY_BUZZER, RELAY_INACTIVE_LEVEL);
  digitalWrite(PIN_RELAY_SPARE, RELAY_INACTIVE_LEVEL);
}

void setBuzzer(bool on) {
  digitalWrite(PIN_RELAY_BUZZER, on ? RELAY_ACTIVE_LEVEL : RELAY_INACTIVE_LEVEL);
}
