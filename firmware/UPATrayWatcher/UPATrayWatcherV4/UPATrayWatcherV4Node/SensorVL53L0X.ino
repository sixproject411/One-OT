#include "soc/i2c_struct.h"
#include "driver/i2c.h"

enum VL53L0XReadState : uint8_t {
  VL53L0X_READ_IDLE = 0,
  VL53L0X_READ_BUSY = 1,
};

unsigned long lastI2cRecoveryAt = 0;

uint8_t consecutiveI2cFailCount1 = 0;
uint8_t consecutiveI2cFailCount2 = 0;
uint8_t consecutiveI2cRecoveryAttempts1 = 0;
uint8_t consecutiveI2cRecoveryAttempts2 = 0;

uint8_t savedStopVar1 = 0;
uint8_t savedStopVar2 = 0;
VL53L0XReadState vl53l0xState1 = VL53L0X_READ_IDLE;
VL53L0XReadState vl53l0xState2 = VL53L0X_READ_IDLE;
unsigned long vl53l0xStartedAt1 = 0;
unsigned long vl53l0xStartedAt2 = 0;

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

void safeResetI2CPeripheral(uint8_t busIndex) {
  if (busIndex == 0) {
    I2C0.int_ena.val = 0;
    I2C0.int_clr.val = 0x1FFF;
  } else {
    I2C1.int_ena.val = 0;
    I2C1.int_clr.val = 0x1FFF;
  }

  if (busIndex == 0) {
    periph_module_disable(PERIPH_I2C0_MODULE);
    delay(I2C_RECOVERY_DELAY_MS);
    periph_module_enable(PERIPH_I2C0_MODULE);
  } else {
    periph_module_disable(PERIPH_I2C1_MODULE);
    delay(I2C_RECOVERY_DELAY_MS);
    periph_module_enable(PERIPH_I2C1_MODULE);
  }
}

void preClearI2CBuses() {
  clearI2CBusWithCount(PIN_SDA_1, PIN_SCL_1, I2C_CLEAR_CLOCK_COUNT * 2);
  clearI2CBusWithCount(PIN_SDA_2, PIN_SCL_2, I2C_CLEAR_CLOCK_COUNT * 2);
  delay(I2C_INIT_SETTLE_DELAY_MS);
}

bool beginI2CBus(TwoWire &bus, uint8_t sda, uint8_t scl, uint8_t busIndex) {
  delay(I2C_INIT_SETTLE_DELAY_MS);

  if (!clearI2CBusForInit(sda, scl)) {
    if (busIndex == 0) {
      periph_module_disable(PERIPH_I2C0_MODULE);
      periph_module_enable(PERIPH_I2C0_MODULE);
    } else {
      periph_module_disable(PERIPH_I2C1_MODULE);
      periph_module_enable(PERIPH_I2C1_MODULE);
    }
    return false;
  }

  if (busIndex == 0) {
    periph_module_disable(PERIPH_I2C0_MODULE);
  } else {
    periph_module_disable(PERIPH_I2C1_MODULE);
  }

  if (!bus.begin(sda, scl, I2C_FREQUENCY)) {
    if (busIndex == 0) {
      periph_module_enable(PERIPH_I2C0_MODULE);
    } else {
      periph_module_enable(PERIPH_I2C1_MODULE);
    }
    return false;
  }

  i2c_set_timeout(busIndex == 0 ? I2C_NUM_0 : I2C_NUM_1, 1048575);

  bus.setTimeOut(I2C_WIRE_TIMEOUT_MS);
  return true;
}

bool initVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl, uint8_t busIndex) {
  if (!beginI2CBus(bus, sda, scl, busIndex)) {
    return false;
  }

  sensor.setBus(&bus);
  sensor.setTimeout(VL53L0X_TIMEOUT_MS);

  for (uint8_t attempt = 0; attempt < 2; attempt++) {
    if (sensor.init() && sensor.setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US)) {
      sensor.setTimeout(VL53L0X_TIMEOUT_MS);
      return true;
    }

    clearI2CBusAggressive(sda, scl);
  }

  return false;
}

void saveStopVariable(VL53L0X &sensor, uint8_t &savedStopVar) {
  savedStopVar = sensor.readReg(0x91);
}

void startVL53L0XMeasurement(VL53L0X &sensor, uint8_t savedStopVar) {
  sensor.writeReg(0x80, 0x01);
  sensor.writeReg(0xFF, 0x01);
  sensor.writeReg(0x00, 0x00);
  sensor.writeReg(0x91, savedStopVar);
  sensor.writeReg(0x00, 0x01);
  sensor.writeReg(0xFF, 0x00);
  sensor.writeReg(0x80, 0x00);
  sensor.writeReg(VL53L0X::SYSRANGE_START, 0x01);
}

bool isVL53L0XDataReady(VL53L0X &sensor) {
  return (sensor.readReg(VL53L0X::RESULT_INTERRUPT_STATUS) & 0x07) != 0;
}

uint16_t readVL53L0XResult(VL53L0X &sensor) {
  uint16_t range = sensor.readReg16Bit(VL53L0X::RESULT_RANGE_STATUS + 10);
  sensor.writeReg(VL53L0X::SYSTEM_INTERRUPT_CLEAR, 0x01);
  return range;
}

bool processNonBlockingMeasurement(
  unsigned long now,
  VL53L0X &sensor,
  VL53L0XReadState &state,
  unsigned long &startedAt,
  uint8_t savedStopVar,
  uint8_t sda,
  uint8_t scl,
  uint16_t &distanceMm,
  bool &timedOut) {
  if (state == VL53L0X_READ_IDLE) {
    if (isI2CBusIdle(sda, scl)) {
      startVL53L0XMeasurement(sensor, savedStopVar);
      state = VL53L0X_READ_BUSY;
      startedAt = now;
    }
    return false;
  }

  if (now - startedAt >= VL53L0X_TIMEOUT_MS) {
    state = VL53L0X_READ_IDLE;
    timedOut = true;
    return false;
  }

  if (!isI2CBusIdle(sda, scl)) {
    return false;
  }

  if (!isVL53L0XDataReady(sensor)) {
    return false;
  }

  distanceMm = readVL53L0XResult(sensor);
  state = VL53L0X_READ_IDLE;
  return true;
}

bool recoverVL53L0X(VL53L0X &sensor, TwoWire &bus, uint8_t sda, uint8_t scl, uint8_t busIndex) {
  bus.end();
  delay(I2C_RECOVERY_DELAY_MS);
  safeResetI2CPeripheral(busIndex);
  bool ok = initVL53L0X(sensor, bus, sda, scl, busIndex);
  if (ok) {
    uint8_t &sv = (busIndex == 0) ? savedStopVar1 : savedStopVar2;
    sv = sensor.readReg(0x91);
    VL53L0XReadState &st = (busIndex == 0) ? vl53l0xState1 : vl53l0xState2;
    st = VL53L0X_READ_IDLE;
  }
  return ok;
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

void updateI2CRecovery(unsigned long now) {
  bool bus1Irrecov = i2cBus1Irrecoverable;
  bool sens1Ok = distanceSensor1Ok;
  bool d1ReadOk = distance1ReadOk;
  bool d1TimedOut = distance1TimedOut;
  bool d1OutOfRange = distance1OutOfRange;

  updateI2CRecoveryForSensor(
    now, distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1, 0,
    bus1Irrecov, sens1Ok, d1ReadOk, d1TimedOut, d1OutOfRange,
    consecutiveI2cFailCount1, consecutiveI2cRecoveryAttempts1);

  i2cBus1Irrecoverable = bus1Irrecov;
  distanceSensor1Ok = sens1Ok;
  distance1ReadOk = d1ReadOk;
  distance1TimedOut = d1TimedOut;
  distance1OutOfRange = d1OutOfRange;

  bool bus2Irrecov = i2cBus2Irrecoverable;
  bool sens2Ok = distanceSensor2Ok;
  bool d2ReadOk = distance2ReadOk;
  bool d2TimedOut = distance2TimedOut;
  bool d2OutOfRange = distance2OutOfRange;

  updateI2CRecoveryForSensor(
    now, distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2, 1,
    bus2Irrecov, sens2Ok, d2ReadOk, d2TimedOut, d2OutOfRange,
    consecutiveI2cFailCount2, consecutiveI2cRecoveryAttempts2);

  i2cBus2Irrecoverable = bus2Irrecov;
  distanceSensor2Ok = sens2Ok;
  distance2ReadOk = d2ReadOk;
  distance2TimedOut = d2TimedOut;
  distance2OutOfRange = d2OutOfRange;

  i2cBusIrrecoverable = i2cBus1Irrecoverable && i2cBus2Irrecoverable;
}

void vl53l0xTask(void *pvParameters) {
  distanceSensor1Ok = initVL53L0X(distanceSensor1, I2C_A, PIN_SDA_1, PIN_SCL_1, 0);
  if (distanceSensor1Ok) {
    saveStopVariable(distanceSensor1, savedStopVar1);
  }

  distanceSensor2Ok = initVL53L0X(distanceSensor2, I2C_B, PIN_SDA_2, PIN_SCL_2, 1);
  if (distanceSensor2Ok) {
    saveStopVariable(distanceSensor2, savedStopVar2);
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
      bool sensor1TimedOut = false;
      bool got1 = processNonBlockingMeasurement(
        now, distanceSensor1, vl53l0xState1, vl53l0xStartedAt1,
        savedStopVar1, PIN_SDA_1, PIN_SCL_1, dist1, sensor1TimedOut);

      distance1ReadOk = got1;
      distance1TimedOut = sensor1TimedOut;

      if (got1) {
        currentDistance1Mm = dist1;

        uint8_t rangeStatus = distanceSensor1.readReg(0x20);
        if (rangeStatus != 0 || dist1 <= VL53L0X_MIN_SIGNAL_MM || dist1 >= VL53L0X_MAX_SIGNAL_MM) {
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
      bool sensor2TimedOut = false;
      bool got2 = processNonBlockingMeasurement(
        now, distanceSensor2, vl53l0xState2, vl53l0xStartedAt2,
        savedStopVar2, PIN_SDA_2, PIN_SCL_2, dist2, sensor2TimedOut);

      distance2ReadOk = got2;
      distance2TimedOut = sensor2TimedOut;

      if (got2) {
        currentDistance2Mm = dist2;

        uint8_t rangeStatus = distanceSensor2.readReg(0x20);
        if (rangeStatus != 0 || dist2 <= VL53L0X_MIN_SIGNAL_MM || dist2 >= VL53L0X_MAX_SIGNAL_MM) {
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

    vTaskDelay(50);

    updateI2CRecovery(now);

    sensorDataUpdated = true;
  }
}
