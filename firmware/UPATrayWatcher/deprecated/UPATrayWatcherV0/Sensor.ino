void printSensorStatus() {
  Serial.print(F("Sensor: "));
  Serial.println(sensor.isPressed() ? F("PRESSED") : F("RELEASED"));
}

void testSensor() {
  Serial.println(F("Testing sensor - Press within 5 seconds"));

  unsigned long startTime = millis();
  while (millis() - startTime < SENSOR_TEST_TIMEOUT_MS) {
    sensor.read();
    if (sensor.wasPressed()) {
      Serial.println(F("Sensor detected!"));
      return;
    }
  }
  Serial.println(F("No sensor input"));
}
