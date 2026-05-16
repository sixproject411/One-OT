bool readVL53L0XBlocking(VL53L0X &sensor, uint16_t &distanceMm) {
  distanceMm = sensor.readRangeSingleMillimeters();
  return !sensor.timeoutOccurred();
}

void vl53l0xTask(void *pvParameters) {
  distanceSensor1Ok = false;
  distanceSensor2Ok = false;

  I2C_A.begin(PIN_SDA_1, PIN_SCL_1, I2C_FREQUENCY);
  distanceSensor1.setBus(&I2C_A);
  distanceSensor1.setTimeout(VL53L0X_TIMEOUT_MS);
  if (distanceSensor1.init()) {
    distanceSensor1.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US);
    distanceSensor1Ok = true;
  }

  I2C_B.begin(PIN_SDA_2, PIN_SCL_2, I2C_FREQUENCY);
  distanceSensor2.setBus(&I2C_B);
  distanceSensor2.setTimeout(VL53L0X_TIMEOUT_MS);
  if (distanceSensor2.init()) {
    distanceSensor2.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US);
    distanceSensor2Ok = true;
  }

  performPOST();

  TickType_t xLastWakeTime = xTaskGetTickCount();

  while (true) {
    vTaskDelayUntil(&xLastWakeTime, pdMS_TO_TICKS(VL53L0X_READ_INTERVAL_MS));

    const unsigned long now = millis();

    distance1ReadOk = false;
    distance2ReadOk = false;
    distance1TimedOut = false;
    distance2TimedOut = false;
    distance1OutOfRange = false;
    distance2OutOfRange = false;

    if (distanceSensor1Ok) {
      uint16_t dist1;
      distance1ReadOk = readVL53L0XBlocking(distanceSensor1, dist1);
      distance1TimedOut = !distance1ReadOk;

      if (distance1ReadOk) {
        if (dist1 > VL53L0X_MIN_SIGNAL_MM && dist1 < VL53L0X_MAX_SIGNAL_MM) {
          currentDistance1Mm = dist1;
        } else {
          distance1OutOfRange = true;
          distance1ReadOk = false;
        }
      }
    }

    if (distanceSensor1Ok && !distance1TimedOut) {
      sensor1FaultStartedAt = 0;
    } else if (sensor1FaultStartedAt == 0) {
      sensor1FaultStartedAt = now;
    }

    if (distanceSensor2Ok) {
      uint16_t dist2;
      distance2ReadOk = readVL53L0XBlocking(distanceSensor2, dist2);
      distance2TimedOut = !distance2ReadOk;

      if (distance2ReadOk) {
        if (dist2 > VL53L0X_MIN_SIGNAL_MM && dist2 < VL53L0X_MAX_SIGNAL_MM) {
          currentDistance2Mm = dist2;
        } else {
          distance2OutOfRange = true;
          distance2ReadOk = false;
        }
      }
    }

    if (distanceSensor2Ok && !distance2TimedOut) {
      sensor2FaultStartedAt = 0;
    } else if (sensor2FaultStartedAt == 0) {
      sensor2FaultStartedAt = now;
    }

    sensorDataUpdated = true;
  }
}
