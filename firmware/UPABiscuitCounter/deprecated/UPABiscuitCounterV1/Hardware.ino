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
  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);
  sortingServo.setPeriodHertz(50);
  sortingServo.attach(SERVO_PIN, 500, 2500);
  sortingServo.write(servoHomeAngle);
  currentServoAngle = servoHomeAngle;
}

void updateHardware() {
  sensor.read();
}

void onBiscuitDetected() {
  biscuitCount++;
  Serial.println("Biscuit detected, count: " + String(biscuitCount));
  updateDisplay();

  if (firebaseInitialized && wifiConnected) {
    publishHardwareState();
  }

  if (biscuitCount >= countThreshold) {
    Serial.println("Threshold reached, triggering sort");
    biscuitCount = 0;
    updateDisplay();
    handleServoMovement();

    if (firebaseInitialized && wifiConnected) {
      publishHardwareState();
    }
  }
}

void updateDisplay() {
  display.setBrightness(displayBrightness);
  display.showNumberDecEx(biscuitCount <= 9999 ? biscuitCount : biscuitCount % 10000, currentDisplayDots, false, 4, 0);
}

void handleServoMovement() {
  int targetAngle;
  if (servoDirection) {
    targetAngle = servoSortAngle;
    servoDirection = false;
  } else {
    targetAngle = servoHomeAngle;
    servoDirection = true;
  }
  sortingServo.write(targetAngle);
  currentServoAngle = targetAngle;
  Serial.println("DEBUG: Servo moved to: " + String(targetAngle));
}

void resetCounter() {
  biscuitCount = 0;
  servoDirection = true;
  sortingServo.write(servoHomeAngle);
  currentServoAngle = servoHomeAngle;
  updateDisplay();
}

int getBiscuitCount() {
  return biscuitCount;
}

int getServoAngle() {
  return currentServoAngle;
}

void testSensor() {
  Serial.println("Testing sensor...");
  onBiscuitDetected();
}

void testServo(int angle) {
  Serial.println("Testing servo to angle: " + String(angle));
  sortingServo.write(angle);
  currentServoAngle = angle;
}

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
