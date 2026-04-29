void clearI2CBus(uint8_t sda, uint8_t scl) {
  pinMode(sda, INPUT_PULLUP);
  pinMode(scl, INPUT_PULLUP);
  delayMicroseconds(I2C_CLEAR_PULSE_US);

  for (uint8_t index = 0; index < I2C_CLEAR_CLOCK_COUNT; index++) {
    pinMode(scl, OUTPUT);
    digitalWrite(scl, LOW);
    delayMicroseconds(I2C_CLEAR_PULSE_US);
    pinMode(scl, INPUT_PULLUP);
    delayMicroseconds(I2C_CLEAR_PULSE_US);
  }

  pinMode(sda, INPUT_PULLUP);
  pinMode(scl, INPUT_PULLUP);
}

bool beginI2CBus(TwoWire &bus, uint8_t sda, uint8_t scl) {
  clearI2CBus(sda, scl);

  if (!bus.begin(sda, scl, I2C_FREQUENCY)) {
    return false;
  }

  bus.setTimeOut(I2C_WIRE_TIMEOUT_MS);
  return true;
}

bool initVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl) {
  if (!beginI2CBus(bus, sda, scl)) {
    return false;
  }

  sensor.setBus(&bus);
  sensor.setTimeout(VL53L0X_TIMEOUT_MS);

  if (!sensor.init()) {
    return false;
  }

  if (!sensor.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US)) {
    return false;
  }

  sensor.startContinuous(VL53L0X_CONTINUOUS_PERIOD_MS);

  return true;
}

bool readVL53L0X(VL53L0X &sensor, uint16_t &distanceMm) {
  distanceMm = sensor.readRangeContinuousMillimeters();
  return !sensor.timeoutOccurred();
}

bool recoverVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl) {
  bus.end();
  delay(I2C_RECOVERY_DELAY_MS);
  return initVL53L0X(sensor, bus, sda, scl);
}

void recoverI2CBus(unsigned long now) {
  lastI2cRecoveryAt = now;
  distanceSensor1Ok = recoverVL53L0X(distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1);
  distanceSensor2Ok = recoverVL53L0X(distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2);

  if (!distanceSensor1Ok) {
    distance1ReadOk = false;
    distance1TimedOut = false;
    distance1OutOfRange = false;
  }

  if (!distanceSensor2Ok) {
    distance2ReadOk = false;
    distance2TimedOut = false;
    distance2OutOfRange = false;
  }
}

void disableI2CBus() {
  i2cBusIrrecoverable = true;
  distanceSensor1Ok = false;
  distanceSensor2Ok = false;
  distance1ReadOk = false;
  distance2ReadOk = false;
  distance1TimedOut = false;
  distance2TimedOut = false;
  distance1OutOfRange = false;
  distance2OutOfRange = false;
}

void updateI2CRecovery(unsigned long now) {
  if (i2cBusIrrecoverable) {
    return;
  }

  const bool sensor1Failed = !distanceSensor1Ok || distance1TimedOut || distanceSensor1.last_status != 0;
  const bool sensor2Failed = !distanceSensor2Ok || distance2TimedOut || distanceSensor2.last_status != 0;

  if (!sensor1Failed && !sensor2Failed) {
    consecutiveI2cFailCount = 0;
    consecutiveI2cRecoveryAttempts = 0;
    return;
  }

  if (consecutiveI2cFailCount < I2C_RECOVERY_THRESHOLD) {
    consecutiveI2cFailCount++;
  }

  if (consecutiveI2cFailCount < I2C_RECOVERY_THRESHOLD) {
    return;
  }

  consecutiveI2cFailCount = 0;

  if (consecutiveI2cRecoveryAttempts >= I2C_RECOVERY_MAX_ATTEMPTS) {
    disableI2CBus();
    return;
  }

  consecutiveI2cRecoveryAttempts++;
  recoverI2CBus(now);
}
