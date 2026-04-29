void initSimulation() {
  simulationInputLength = 0;
  simulationInputBuffer[0] = '\0';
  dhtReadOk = false;
  temperatureReadOk = false;
  humidityReadOk = false;
  distance1ReadOk = false;
  distance2ReadOk = false;
  distance1TimedOut = false;
  distance2TimedOut = false;
  distance1OutOfRange = false;
  distance2OutOfRange = false;
}

void printSimulationHelp() {
  Serial.println("Simulation commands:");
  Serial.println("help");
  Serial.println("rst");
  Serial.println("temp:<value>");
  Serial.println("hum:<value>");
  Serial.println("s1:<distance_mm>");
  Serial.println("s2:<distance_mm>");
  Serial.println("temp:24 hum:58 s1:150 s2:42");
  Serial.println("s1:150");
  Serial.println("s1:250");
  Serial.println("s2:42");
  Serial.println("s2:250");
  Serial.println("distance < TRAY_DETECT_THRESHOLD_MM means tray detected");
}

bool parseSimulationToken(const char *line, const char *key, float &value) {
  const char *start = strstr(line, key);

  if (start == nullptr) {
    return false;
  }

  value = atof(start + strlen(key));
  return true;
}

bool parseSimulationToken(const char *line, const char *key, uint16_t &value) {
  const char *start = strstr(line, key);

  if (start == nullptr) {
    return false;
  }

  const long parsedValue = atol(start + strlen(key));

  if (parsedValue < 0) {
    value = 0;
  } else if (parsedValue > 65535) {
    value = 65535;
  } else {
    value = parsedValue;
  }

  return true;
}

bool applySimulationInput() {
  bool updated = false;

  if (strcmp(simulationInputBuffer, "help") == 0) {
    printSimulationHelp();
    return true;
  }

  if (strcmp(simulationInputBuffer, "rst") == 0) {
    Serial.println("Restarting ESP32");
    Serial.flush();
    ESP.restart();
    return true;
  }

  if (parseSimulationToken(simulationInputBuffer, "temp:", currentTemperature)) {
    temperatureReadOk = true;
    updated = true;
  }

  if (parseSimulationToken(simulationInputBuffer, "hum:", currentHumidity)) {
    humidityReadOk = true;
    updated = true;
  }

  if (parseSimulationToken(simulationInputBuffer, "s1:", currentDistance1Mm)) {
    distance1OutOfRange = currentDistance1Mm <= VL53L0X_MIN_SIGNAL_MM || currentDistance1Mm >= VL53L0X_MAX_SIGNAL_MM;
    distance1ReadOk = !distance1OutOfRange;
    distance1TimedOut = false;
    updated = true;
  }

  if (parseSimulationToken(simulationInputBuffer, "s2:", currentDistance2Mm)) {
    distance2OutOfRange = currentDistance2Mm <= VL53L0X_MIN_SIGNAL_MM || currentDistance2Mm >= VL53L0X_MAX_SIGNAL_MM;
    distance2ReadOk = !distance2OutOfRange;
    distance2TimedOut = false;
    updated = true;
  }

  dhtReadOk = temperatureReadOk && humidityReadOk;

  return updated;
}

bool processSimulation() {
  bool updated = false;

  while (Serial.available() > 0) {
    const char inputChar = Serial.read();

    if (inputChar == '\r') {
      continue;
    }

    if (inputChar == '\n') {
      simulationInputBuffer[simulationInputLength] = '\0';

      if (simulationInputLength > 0) {
        updated = applySimulationInput();
      }

      simulationInputLength = 0;
      simulationInputBuffer[0] = '\0';
      continue;
    }

    if (simulationInputLength < SIMULATION_INPUT_BUFFER_SIZE - 1) {
      simulationInputBuffer[simulationInputLength] = inputChar;
      simulationInputLength++;
      simulationInputBuffer[simulationInputLength] = '\0';
    }
  }

  return updated;
}
