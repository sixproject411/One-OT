void setBuzzer(bool state) {
  digitalWrite(BUZZER_PIN, state ? HIGH : LOW);
}

void testBuzzer() {
  for (uint8_t i = 0; i < 3; i++) {
    setBuzzer(true);
    delay(100);
    setBuzzer(false);
    delay(100);
  }
}
