#if defined(ENABLE_OFFLINE_MODE)

bool validateDeviceId(const String& requestedId) {
  String actualDeviceId = DEVICE_ID;
  return requestedId == actualDeviceId;
}

void processSerialCommand(char* command) {
  String cmd = String(command);
  cmd.trim();

  if (cmd.length() == 0) return;

  if (cmd.startsWith("?DEVICE:")) {
    String requestedId = cmd.substring(8);
    if (validateDeviceId(requestedId)) {
      Serial.println("DEVICE:OK");
    } else {
      Serial.print("DEVICE:ERROR:");
      Serial.println(requestedId);
    }
  } else if (cmd == "?STATUS") {
    Serial.print("STATUS:");
#if defined(ENABLE_ONLINE_MODE)
    Serial.print(wifiConnected ? 1 : 0);
#else
    Serial.print(0);
#endif
    Serial.print(",");
    Serial.print(millis() / 1000);
    Serial.print(",");
#if defined(ENABLE_ONLINE_MODE)
    Serial.print(WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "0.0.0.0");
#else
    Serial.print("0.0.0.0");
#endif
    Serial.print(",");
    Serial.print(biscuitCount);
    Serial.print(",");

#if CONTROL_MODE == "servo"
    Serial.println(currentServoAngle);
#elif CONTROL_MODE == "pneumatic"
    Serial.println(pneumaticValveState ? 1 : 0);
#endif
  } else if (cmd == "?SETTINGS") {
    Serial.print("SETTINGS:");
    Serial.print("mode:"); Serial.print(CONTROL_MODE); Serial.print(",");
    Serial.print("countThreshold:"); Serial.print(countThreshold); Serial.print(",");
    Serial.print("sensorDebounceMs:"); Serial.print(sensorDebounceMs); Serial.print(",");
    Serial.print("displayBrightness:"); Serial.print(displayBrightness); Serial.print(",");
    Serial.print("delayBeforeSort:"); Serial.print(delayBeforeSort); Serial.print(",");
    Serial.print("delayAfterSort:"); Serial.print(delayAfterSort); Serial.print(",");
    Serial.print("delayBeforeHome:"); Serial.print(delayBeforeHome); Serial.print(",");
    Serial.print("delayAfterHome:"); Serial.print(delayAfterHome); Serial.print(",");

#if CONTROL_MODE == "servo"
    Serial.print("servoHomeAngle:"); Serial.print(servoHomeAngle); Serial.print(",");
    Serial.print("servoSortAngle:"); Serial.print(servoSortAngle);

#elif CONTROL_MODE == "pneumatic"
    Serial.print("invertOutput:"); Serial.print(invertOutput ? "true" : "false");
#endif

    Serial.println();
  } else if (cmd.startsWith("!DEBOUNCE:")) {
    int value = cmd.substring(10).toInt();
    if (value >= 10 && value <= 200) {
      sensorDebounceMs = value;
      saveSettings();
      showSuccessFeedback();
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid debounce (10-200ms)");
    }
  } else if (cmd.startsWith("!BRIGHTNESS:")) {
    int value = cmd.substring(12).toInt();
    if (value >= 0 && value <= 15) {
      displayBrightness = value;
      display.setBrightness(displayBrightness);
      saveSettings();
      showSuccessFeedback();
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid brightness (0-15)");
    }
  } else if (cmd.startsWith("!DELAY_BEFORE_SORT:")) {
    int value = cmd.substring(19).toInt();
    if (value >= 0 && value <= 10000) {
      delayBeforeSort = value;
      saveSettings();
      showSuccessFeedback();
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid delay (0-10000ms)");
    }
  } else if (cmd.startsWith("!DELAY_AFTER_SORT:")) {
    int value = cmd.substring(18).toInt();
    if (value >= 0 && value <= 10000) {
      delayAfterSort = value;
      saveSettings();
      showSuccessFeedback();
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid delay (0-10000ms)");
    }
  } else if (cmd.startsWith("!DELAY_BEFORE_HOME:")) {
    int value = cmd.substring(19).toInt();
    if (value >= 0 && value <= 10000) {
      delayBeforeHome = value;
      saveSettings();
      showSuccessFeedback();
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid delay (0-10000ms)");
    }
  } else if (cmd.startsWith("!DELAY_AFTER_HOME:")) {
    int value = cmd.substring(18).toInt();
    if (value >= 0 && value <= 10000) {
      delayAfterHome = value;
      saveSettings();
      showSuccessFeedback();
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid delay (0-10000ms)");
    }
  } else if (cmd == "!RESET") {
    Serial.println("OK");
    delay(100);
    ESP.restart();
  } else if (cmd == "!RESET_COUNT") {
    biscuitCount = 0;
    showSuccessFeedback();
    Serial.println("OK");
  } else if (cmd == "!DEFAULTS") {
    countThreshold = DEFAULT_COUNT_THRESHOLD;
    sensorDebounceMs = DEFAULT_SENSOR_DEBOUNCE_MS;
    displayBrightness = DEFAULT_DISPLAY_BRIGHTNESS;
    delayBeforeSort = DEFAULT_DELAY_BEFORE_SORT;
    delayAfterSort = DEFAULT_DELAY_AFTER_SORT;
    delayBeforeHome = DEFAULT_DELAY_BEFORE_HOME;
    delayAfterHome = DEFAULT_DELAY_AFTER_HOME;

#if CONTROL_MODE == "servo"
    servoHomeAngle = DEFAULT_SERVO_HOME_ANGLE;
    servoSortAngle = DEFAULT_SERVO_SORT_ANGLE;
  
#elif CONTROL_MODE == "pneumatic"
    invertOutput = DEFAULT_INVERT_OUTPUT;
#endif

    saveSettings();
    display.setBrightness(displayBrightness);
    showSuccessFeedback();
    Serial.println("OK");
  } else if (cmd == "!TEST_SENSOR") {
    onBiscuitDetected();
    Serial.println("OK");
  }
#if CONTROL_MODE == "servo"
  else if (cmd.startsWith("!SERVO:")) {
    String position = cmd.substring(7);
    position.toUpperCase();
    if (position == "HOME") {
      sortingServo.write(servoHomeAngle);
      currentServoAngle = servoHomeAngle;
      Serial.println("OK");
    } else if (position == "SORT") {
      sortingServo.write(servoSortAngle);
      currentServoAngle = servoSortAngle;
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid servo position (HOME or SORT)");
    }
  }
#elif CONTROL_MODE == "pneumatic"
  else if (cmd.startsWith("!VALVE:")) {
    String action = cmd.substring(7);
    action.toUpperCase();
    if (action == "ACTIVATE") {
      digitalWrite(PNEUMATIC_PIN, invertOutput ? LOW : HIGH);
      pneumaticValveState = true;
      Serial.println("OK");
    } else if (action == "DEACTIVATE") {
      digitalWrite(PNEUMATIC_PIN, invertOutput ? HIGH : LOW);
      pneumaticValveState = false;
      Serial.println("OK");
    } else {
      Serial.println("ERROR:Invalid valve action (ACTIVATE or DEACTIVATE)");
    }
  }
#endif
  else if (cmd.startsWith("!DISPLAY:")) {
    int value = cmd.substring(9).toInt();
    display.showNumberDec(value, false);
    Serial.println("OK");
  } else {
    Serial.println("ERROR:Unknown command");
  }
}

void serialEvent() {
  while (Serial.available()) {
    char c = Serial.read();

    if (c == '\n' || serialBufferIndex >= SERIAL_BUFFER_SIZE - 2) {
      serialBuffer[serialBufferIndex] = '\0';
      processSerialCommand(serialBuffer);
      serialBufferIndex = 0;
    } else if (c != '\r') {
      if (serialBufferIndex < SERIAL_BUFFER_SIZE - 1) {
        serialBuffer[serialBufferIndex++] = c;
      }
    }
  }
}

#else

void serialEvent() {}

#endif
