void setBuzzer(bool state) {
  digitalWrite(BUZZER_PIN, state ? HIGH : LOW);
}

void testBuzzer() {
  for (uint8_t i = 0; i < BUZZER_TEST_CYCLES; i++) {
    setBuzzer(true);
    delay(BUZZER_TEST_DELAY_MS);
    setBuzzer(false);
    delay(BUZZER_TEST_DELAY_MS);
  }
}
