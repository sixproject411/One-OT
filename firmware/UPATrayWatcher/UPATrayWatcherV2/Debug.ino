void printSensorLine() {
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
    Serial.println("ERROR");
  } else if (distance2TimedOut) {
    Serial.println("TIMEOUT");
  } else if (distance2ReadOk) {
    Serial.print(currentDistance2Mm);
    Serial.println(" mm");
  } else {
    Serial.println("ERROR");
  }
}
