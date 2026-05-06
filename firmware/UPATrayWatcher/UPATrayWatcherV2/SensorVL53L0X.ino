void clearI2CBusWithCount(uint8_t sda, uint8_t scl, uint16_t clockCount) {
  pinMode(sda, INPUT_PULLUP);
  pinMode(scl, INPUT_PULLUP);
  delayMicroseconds(I2C_CLEAR_PULSE_US);

  for (uint16_t index = 0; index < clockCount; index++) {
    pinMode(scl, OUTPUT);
    digitalWrite(scl, LOW);
    delayMicroseconds(I2C_CLEAR_PULSE_US);
    pinMode(scl, INPUT_PULLUP);
    delayMicroseconds(I2C_CLEAR_PULSE_US);
  }

  pinMode(sda, INPUT_PULLUP);
  pinMode(scl, INPUT_PULLUP);
}

void clearI2CBus(uint8_t sda, uint8_t scl) {
  clearI2CBusWithCount(sda, scl, I2C_CLEAR_CLOCK_COUNT);
}

bool isI2CBusIdle(uint8_t sda, uint8_t scl) {
  return digitalRead(sda) == HIGH && digitalRead(scl) == HIGH;
}

bool clearI2CBusForInit(uint8_t sda, uint8_t scl) {
  for (uint8_t pass = 0; pass < I2C_INIT_CLEAR_PASSES; pass++) {
    clearI2CBus(sda, scl);

    if (isI2CBusIdle(sda, scl)) {
      return true;
    }

    delay(I2C_RECOVERY_DELAY_MS);
  }

  return isI2CBusIdle(sda, scl);
}

bool clearI2CBusAggressive(uint8_t sda, uint8_t scl) {
  clearI2CBusWithCount(sda, scl, I2C_CLEAR_CLOCK_COUNT * 2);
  delay(I2C_RECOVERY_DELAY_MS);
  return isI2CBusIdle(sda, scl);
}

void resetI2CReadState(bool &readOk, bool &timedOut, bool &outOfRange) {
  readOk = false;
  timedOut = false;
  outOfRange = false;
}

void disableI2CBus(bool &busIrrecoverable, bool &sensorOk, bool &readOk, bool &timedOut, bool &outOfRange) {
  busIrrecoverable = true;
  sensorOk = false;
  resetI2CReadState(readOk, timedOut, outOfRange);
  i2cBusIrrecoverable = i2cBus1Irrecoverable && i2cBus2Irrecoverable;
}

#if USE_SOFTWARE_I2C

bool beginI2CBus(SoftWire &bus, uint8_t sda, uint8_t scl) {
  delay(I2C_INIT_SETTLE_DELAY_MS);

  if (!clearI2CBusForInit(sda, scl)) {
    return false;
  }

  if (!bus.begin(sda, scl, I2C_FREQUENCY)) {
    return false;
  }

  return true;
}

bool initVL53L0X(VL53L0XSoft &sensor, SoftWire &bus, uint8_t sda, uint8_t scl) {
  if (!beginI2CBus(bus, sda, scl)) {
    return false;
  }

  sensor.setBus(&bus);
  sensor.setTimeout(I2C_WIRE_TIMEOUT_MS);

  for (uint8_t attempt = 0; attempt < 2; attempt++) {
    if (sensor.init() && sensor.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US)) {
      sensor.setTimeout(VL53L0X_TIMEOUT_MS);
      sensor.startContinuous(VL53L0X_CONTINUOUS_PERIOD_MS);
      return true;
    }

    clearI2CBusAggressive(sda, scl);
  }

  return false;
}

bool readVL53L0X(VL53L0XSoft &sensor, uint16_t &distanceMm, uint8_t sda, uint8_t scl) {
  if (!isI2CBusIdle(sda, scl)) {
    return false;
  }

  sensor.setTimeout(I2C_WIRE_TIMEOUT_MS);
  distanceMm = sensor.readRangeContinuousMillimeters();
  return !sensor.timeoutOccurred();
}

bool recoverVL53L0X(VL53L0XSoft &sensor, SoftWire &bus, uint8_t sda, uint8_t scl) {
  delay(I2C_RECOVERY_DELAY_MS);
  return initVL53L0X(sensor, bus, sda, scl);
}

void recoverI2CBus(
  unsigned long now,
  VL53L0XSoft &sensor,
  SoftWire &bus,
  uint8_t sda,
  uint8_t scl,
  bool &sensorOk,
  bool &readOk,
  bool &timedOut,
  bool &outOfRange) {
  lastI2cRecoveryAt = now;
  sensorOk = recoverVL53L0X(sensor, bus, sda, scl);

  if (!sensorOk) {
    resetI2CReadState(readOk, timedOut, outOfRange);
  }
}

void updateI2CRecoveryForSensor(
  unsigned long now,
  VL53L0XSoft &sensor,
  SoftWire &bus,
  uint8_t sda,
  uint8_t scl,
  bool &busIrrecoverable,
  bool &sensorOk,
  bool &readOk,
  bool &timedOut,
  bool &outOfRange,
  uint8_t &failCount,
  uint8_t &recoveryAttempts) {
  if (busIrrecoverable) {
    return;
  }

  const bool sensorFailed = !sensorOk || timedOut || sensor.last_status != 0 || !isI2CBusIdle(sda, scl);

  if (!sensorFailed) {
    failCount = 0;
    recoveryAttempts = 0;
    return;
  }

  if (failCount < I2C_RECOVERY_THRESHOLD) {
    failCount++;
  }

  if (failCount < I2C_RECOVERY_THRESHOLD) {
    return;
  }

  failCount = 0;

  if (recoveryAttempts >= I2C_RECOVERY_MAX_ATTEMPTS) {
    disableI2CBus(busIrrecoverable, sensorOk, readOk, timedOut, outOfRange);
    return;
  }

  recoveryAttempts++;
  recoverI2CBus(now, sensor, bus, sda, scl, sensorOk, readOk, timedOut, outOfRange);
}

#else

void forceResetI2CPeripheral(uint8_t busIndex) {
  if (busIndex == 0) {
    periph_module_disable(PERIPH_I2C0_MODULE);
    delay(I2C_RECOVERY_DELAY_MS);
    periph_module_enable(PERIPH_I2C0_MODULE);
    return;
  }

  periph_module_disable(PERIPH_I2C1_MODULE);
  delay(I2C_RECOVERY_DELAY_MS);
  periph_module_enable(PERIPH_I2C1_MODULE);
}

bool beginI2CBus(TwoWire &bus, uint8_t sda, uint8_t scl, uint8_t busIndex) {
  delay(I2C_INIT_SETTLE_DELAY_MS);

  if (busIndex == 0) {
    periph_module_disable(PERIPH_I2C0_MODULE);
  } else {
    periph_module_disable(PERIPH_I2C1_MODULE);
  }

  if (!clearI2CBusForInit(sda, scl)) {
    if (busIndex == 0) {
      periph_module_enable(PERIPH_I2C0_MODULE);
    } else {
      periph_module_enable(PERIPH_I2C1_MODULE);
    }
    return false;
  }

  if (!bus.begin(sda, scl, I2C_FREQUENCY)) {
    if (busIndex == 0) {
      periph_module_enable(PERIPH_I2C0_MODULE);
    } else {
      periph_module_enable(PERIPH_I2C1_MODULE);
    }
    return false;
  }

  bus.setTimeOut(I2C_WIRE_TIMEOUT_MS);
  return true;
}

bool initVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl, uint8_t busIndex) {
  if (!beginI2CBus(bus, sda, scl, busIndex)) {
    return false;
  }

  sensor.setBus(&bus);
  sensor.setTimeout(I2C_WIRE_TIMEOUT_MS);

  for (uint8_t attempt = 0; attempt < 2; attempt++) {
    if (sensor.init() && sensor.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US)) {
      sensor.setTimeout(VL53L0X_TIMEOUT_MS);
      sensor.startContinuous(VL53L0X_CONTINUOUS_PERIOD_MS);
      return true;
    }

    clearI2CBusAggressive(sda, scl);
  }

  return false;
}

bool readVL53L0X(VL53L0X &sensor, uint16_t &distanceMm, uint8_t sda, uint8_t scl) {
  if (!isI2CBusIdle(sda, scl)) {
    return false;
  }

  sensor.setTimeout(I2C_WIRE_TIMEOUT_MS);
  distanceMm = sensor.readRangeContinuousMillimeters();
  return !sensor.timeoutOccurred();
}

bool recoverVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl, uint8_t busIndex) {
  bus.end();
  delay(I2C_RECOVERY_DELAY_MS);
  forceResetI2CPeripheral(busIndex);
  return initVL53L0X(sensor, bus, sda, scl, busIndex);
}

void recoverI2CBus(
  unsigned long now,
  VL53L0X &sensor,
  TwoWire &bus,
  uint8_t sda,
  uint8_t scl,
  uint8_t busIndex,
  bool &sensorOk,
  bool &readOk,
  bool &timedOut,
  bool &outOfRange) {
  lastI2cRecoveryAt = now;
  sensorOk = recoverVL53L0X(sensor, bus, sda, scl, busIndex);

  if (!sensorOk) {
    resetI2CReadState(readOk, timedOut, outOfRange);
  }
}

void updateI2CRecoveryForSensor(
  unsigned long now,
  VL53L0X &sensor,
  TwoWire &bus,
  uint8_t sda,
  uint8_t scl,
  uint8_t busIndex,
  bool &busIrrecoverable,
  bool &sensorOk,
  bool &readOk,
  bool &timedOut,
  bool &outOfRange,
  uint8_t &failCount,
  uint8_t &recoveryAttempts) {
  if (busIrrecoverable) {
    return;
  }

  const bool sensorFailed = !sensorOk || timedOut || sensor.last_status != 0 || !isI2CBusIdle(sda, scl);

  if (!sensorFailed) {
    failCount = 0;
    recoveryAttempts = 0;
    return;
  }

  if (failCount < I2C_RECOVERY_THRESHOLD) {
    failCount++;
  }

  if (failCount < I2C_RECOVERY_THRESHOLD) {
    return;
  }

  failCount = 0;

  if (recoveryAttempts >= I2C_RECOVERY_MAX_ATTEMPTS) {
    disableI2CBus(busIrrecoverable, sensorOk, readOk, timedOut, outOfRange);
    return;
  }

  recoveryAttempts++;
  recoverI2CBus(now, sensor, bus, sda, scl, busIndex, sensorOk, readOk, timedOut, outOfRange);
}

#endif

void updateI2CRecovery(unsigned long now) {
#if USE_SOFTWARE_I2C
  updateI2CRecoveryForSensor(
    now,
    distanceSensor1,
    I2C_A,
    PIN_SDA_1,
    PIN_SCL_1,
    i2cBus1Irrecoverable,
    distanceSensor1Ok,
    distance1ReadOk,
    distance1TimedOut,
    distance1OutOfRange,
    consecutiveI2cFailCount1,
    consecutiveI2cRecoveryAttempts1);
  updateI2CRecoveryForSensor(
    now,
    distanceSensor2,
    I2C_B,
    PIN_SDA_2,
    PIN_SCL_2,
    i2cBus2Irrecoverable,
    distanceSensor2Ok,
    distance2ReadOk,
    distance2TimedOut,
    distance2OutOfRange,
    consecutiveI2cFailCount2,
    consecutiveI2cRecoveryAttempts2);
#else
  updateI2CRecoveryForSensor(
    now,
    distanceSensor1,
    I2C_A,
    PIN_SDA_1,
    PIN_SCL_1,
    0,
    i2cBus1Irrecoverable,
    distanceSensor1Ok,
    distance1ReadOk,
    distance1TimedOut,
    distance1OutOfRange,
    consecutiveI2cFailCount1,
    consecutiveI2cRecoveryAttempts1);
  updateI2CRecoveryForSensor(
    now,
    distanceSensor2,
    I2C_B,
    PIN_SDA_2,
    PIN_SCL_2,
    1,
    i2cBus2Irrecoverable,
    distanceSensor2Ok,
    distance2ReadOk,
    distance2TimedOut,
    distance2OutOfRange,
    consecutiveI2cFailCount2,
    consecutiveI2cRecoveryAttempts2);
#endif
  i2cBusIrrecoverable = i2cBus1Irrecoverable && i2cBus2Irrecoverable;
}
