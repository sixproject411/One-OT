void initializeHardware() {
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);

  sensor.begin();
  sensor.onPressed(onBiscuitDetected);
  display.setBrightness(displayBrightness);
  uint8_t data[] = { 0xff, 0xff, 0xff, 0xff };
  display.setSegments(data);
  display.clear();
  display.showNumberDec(0, false);

#if CONTROL_MODE == "servo"
  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);
  sortingServo.setPeriodHertz(50);
  sortingServo.attach(SERVO_PIN, 500, 2500);
  sortingServo.write(servoHomeAngle);
  currentServoAngle = servoHomeAngle;
  
#elif CONTROL_MODE == "pneumatic"
  pinMode(PNEUMATIC_PIN, OUTPUT);
  digitalWrite(PNEUMATIC_PIN, invertOutput ? HIGH : LOW);
  pneumaticValveState = false;
#endif
}

void updateHardware() {
  sensor.read();
}

void sortingTaskLoop(void* parameter) {
  for (;;) {
    if (sortingTrigger) {
      sortingTrigger = false;
      handleSortingAction();
    }
    vTaskDelay(10 / portTICK_PERIOD_MS);
  }
}

void onBiscuitDetected() {
  biscuitCount++;
  Serial.println("Biscuit detected, count: " + String(biscuitCount));
  updateDisplay();

#if defined(ENABLE_ONLINE_MODE)
  if (firebaseInitialized && wifiConnected) {
    publishHardwareState();
  }
#endif

  if (biscuitCount >= countThreshold) {
    Serial.println("Threshold reached, triggering sort");
    biscuitCount = 0;
    updateDisplay();
    sortingTrigger = true;

#if defined(ENABLE_ONLINE_MODE)
    if (firebaseInitialized && wifiConnected) {
      publishHardwareState();
    }
#endif
  }
}

void updateDisplay() {
  display.setBrightness(displayBrightness);
  display.showNumberDecEx(biscuitCount <= 9999 ? biscuitCount : biscuitCount % 10000, currentDisplayDots, false, 4, 0);
}

void handleSortingAction() {
#if CONTROL_MODE == "servo"
  int targetAngle;
  bool isSortMove = servoDirection;

  if (isSortMove) {
    delay(delayBeforeSort);
    targetAngle = servoSortAngle;
    servoDirection = false;
  } else {
    delay(delayBeforeHome);
    targetAngle = servoHomeAngle;
    servoDirection = true;
  }

  sortingServo.write(targetAngle);
  currentServoAngle = targetAngle;
  Serial.println("DEBUG: Servo moved to: " + String(targetAngle));

  if (isSortMove) {
    delay(delayAfterSort);
  } else {
    delay(delayAfterHome);
  }

#elif CONTROL_MODE == "pneumatic"
  delay(delayBeforeSort);
  
  if (invertOutput) {
    digitalWrite(PNEUMATIC_PIN, LOW);
  } else {
    digitalWrite(PNEUMATIC_PIN, HIGH);
  }
  pneumaticValveState = true;
  Serial.println("DEBUG: Pneumatic valve ACTIVATED");

  delay(delayAfterSort);

  if (invertOutput) {
    digitalWrite(PNEUMATIC_PIN, HIGH);
  } else {
    digitalWrite(PNEUMATIC_PIN, LOW);
  }
  pneumaticValveState = false;
  Serial.println("DEBUG: Pneumatic valve DEACTIVATED");

  delay(delayBeforeHome);
#endif
}

void resetCounter() {
  biscuitCount = 0;
  
#if CONTROL_MODE == "servo"
  servoDirection = true;
  sortingServo.write(servoHomeAngle);
  currentServoAngle = servoHomeAngle;
#elif CONTROL_MODE == "pneumatic"
  digitalWrite(PNEUMATIC_PIN, invertOutput ? HIGH : LOW);
  pneumaticValveState = false;
#endif
  
  updateDisplay();
}

int getBiscuitCount() {
  return biscuitCount;
}

#if CONTROL_MODE == "servo"
int getServoAngle() {
  return currentServoAngle;
}
#endif

void testSensor() {
  Serial.println("Testing sensor...");
  onBiscuitDetected();
}

void testActuator(String action) {
#if CONTROL_MODE == "servo"
  if (action == "home") {
    Serial.println("Testing servo to home: " + String(servoHomeAngle));
    sortingServo.write(servoHomeAngle);
    currentServoAngle = servoHomeAngle;
  } else if (action == "sort") {
    Serial.println("Testing servo to sort: " + String(servoSortAngle));
    sortingServo.write(servoSortAngle);
    currentServoAngle = servoSortAngle;
  }
  
#elif CONTROL_MODE == "pneumatic"
  if (action == "activate") {
    Serial.println("Testing pneumatic valve activation");
    digitalWrite(PNEUMATIC_PIN, invertOutput ? LOW : HIGH);
    pneumaticValveState = true;
    delay(1000);
    digitalWrite(PNEUMATIC_PIN, invertOutput ? HIGH : LOW);
    pneumaticValveState = false;
  }
#endif
}

#if CONTROL_MODE == "servo"
void testServo(int angle) {
  Serial.println("Testing servo to angle: " + String(angle));
  sortingServo.write(angle);
  currentServoAngle = angle;
}
#endif

void testDisplay(int value) {
  Serial.println("Testing display with value: " + String(value));
  display.showNumberDec(value, false);
}

void showText(String text, uint8_t dots = 0) {
  uint8_t segments[4] = { 0, 0, 0, 0 };

  for (int i = 0; i < 4 && i < text.length(); i++) {
    char c = toupper(text[i]);

    if (c >= 'A' && c <= 'Z') {
      segments[i] = charSegments[c - 'A'];
    } else if (c >= '0' && c <= '9') {
      segments[i] = display.encodeDigit(c - '0');
    } else {
      segments[i] = 0;
    }
  }

  if (dots != 0) {
    for (int i = 0; i < 4; i++) {
      if (dots & (0x80 >> i)) {
        segments[i] |= 0x80;
      }
    }
  }

  display.setSegments(segments);
}

void updateDisplayDots(uint8_t dots) {
  currentDisplayDots = dots;
  display.showNumberDecEx(biscuitCount <= 9999 ? biscuitCount : biscuitCount % 10000, dots, false, 4, 0);
}

void showSuccessFeedback() {
  int savedCount = biscuitCount;
  uint8_t savedDots = currentDisplayDots;
  showText(DISPLAY_TEXT_SUCCESS, savedDots);
  delay(1000);
  biscuitCount = savedCount;
  currentDisplayDots = savedDots;
  updateDisplay();
}
