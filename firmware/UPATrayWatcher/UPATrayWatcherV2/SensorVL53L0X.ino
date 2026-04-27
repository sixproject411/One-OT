bool initVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl) {
  bus.begin(sda, scl, I2C_FREQUENCY);
  sensor.setBus(&bus);
  sensor.setTimeout(VL53L0X_TIMEOUT_MS);

  if (!sensor.init()) {
    return false;
  }

  sensor.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US);
  sensor.startContinuous(VL53L0X_CONTINUOUS_PERIOD_MS);

  return true;
}

bool readVL53L0X(VL53L0X &sensor, uint16_t &distanceMm) {
  distanceMm = sensor.readRangeContinuousMillimeters();
  return !sensor.timeoutOccurred();
}
