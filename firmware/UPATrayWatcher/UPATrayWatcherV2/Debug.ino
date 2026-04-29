void printSlotState(const char *label, bool occupied, unsigned long startedAt, unsigned long now) {
  Serial.print("| ");
  Serial.print(label);
  Serial.print(":");

  if (occupied) {
    Serial.print((now - startedAt) / 1000.0, 1);
    Serial.print("s");
  } else {
    Serial.print("empty");
  }
}

void printAlarmState() {
  Serial.print(" [");

  if (i2cBusIrrecoverable) {
    Serial.print("I2C DEAD");
  } else if (activeAlarmPattern == ALARM_PATTERN_S1) {
    Serial.print("S1");
  } else if (activeAlarmPattern == ALARM_PATTERN_S2) {
    Serial.print("S2");
  } else if (activeAlarmPattern == ALARM_PATTERN_ALL) {
    Serial.print("ALL");
  } else if (activeAlarmPattern == ALARM_PATTERN_WARN) {
    Serial.print("WARN");
  } else {
    Serial.print("OFF");
  }

  Serial.println("]");
}

void printSensorLine() {
  const unsigned long now = millis();

  if (temperatureReadOk) {
    Serial.print("Temp: ");
    Serial.print(currentTemperature, 1);
    Serial.print("*c");
  } else {
    Serial.print("Temp: ERROR");
  }

  Serial.print("| Hum: ");

  if (humidityReadOk) {
    Serial.print(currentHumidity, 1);
  } else {
    Serial.print("ERROR");
  }

  Serial.print("| distance1: ");

  if (!distanceSensor1Ok) {
    Serial.print("ERROR");
  } else if (distance1OutOfRange) {
    Serial.print("NO SIGNAL");
  } else if (distance1TimedOut) {
    Serial.print("TIMEOUT");
  } else if (distance1ReadOk) {
    Serial.print(currentDistance1Mm);
    Serial.print(" mm");
  } else {
    Serial.print("ERROR");
  }

  Serial.print("| distance2: ");

  if (!distanceSensor2Ok) {
    Serial.print("ERROR");
  } else if (distance2OutOfRange) {
    Serial.print("NO SIGNAL");
  } else if (distance2TimedOut) {
    Serial.print("TIMEOUT");
  } else if (distance2ReadOk) {
    Serial.print(currentDistance2Mm);
    Serial.print(" mm");
  } else {
    Serial.print("ERROR");
  }

  printSlotState("S1", slotS1Occupied, slotS1StartedAt, now);
  printSlotState("S2", slotS2Occupied, slotS2StartedAt, now);
  printAlarmState();
}
