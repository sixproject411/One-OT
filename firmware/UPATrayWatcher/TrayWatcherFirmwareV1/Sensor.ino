void printSensorStatus() {
#ifdef DEBUG_MODE
  Serial.print(F("Sensor: "));
  Serial.println(sensor.isPressed() ? F("PRESSED") : F("RELEASED"));
#endif
}

void testSensor() {
  Serial.println(F("Testing sensor - Press within 5 seconds"));

  unsigned long startTime = millis();
  while (millis() - startTime < 5000) {
    sensor.read();
    if (sensor.wasPressed()) {
      Serial.println(F("Sensor detected!"));
      return;
    }
  }
  Serial.println(F("No sensor input"));
}
