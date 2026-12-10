#if UPA_PM_READING_MODE == UPA_PM_READING_MODE_DUMMY

static uint32_t dummyLastSampleAt = 0;
static float dummyEnergyKwh = 1234.5f;

void pollPowerMeterSlot(uint8_t slotIndex) {
  if (slotIndex >= MAX_MODBUS_SLAVES) return;
  SlaveSlot &slot = slaveSlots[slotIndex];
  if (!slot.isPrimary) return;

  const uint32_t now = millis();
  const uint32_t elapsedMs = dummyLastSampleAt == 0 ? 0 : now - dummyLastSampleAt;
  dummyLastSampleAt = now;

  constexpr float dummyPowerKw = 1.75f;
  dummyEnergyKwh += dummyPowerKw * static_cast<float>(elapsedMs) / 3600000.0f;

  PowerReading reading;
  reading.voltage = 220.0f;
  reading.voltageRN = 220.1f;
  reading.voltageSN = 219.8f;
  reading.voltageTN = 220.2f;
  reading.voltageRS = 381.2f;
  reading.voltageST = 380.9f;
  reading.voltageTR = 381.4f;
  reading.voltageLLAvg = 381.2f;
  reading.current = 8.0f;
  reading.currentR = 8.1f;
  reading.currentS = 7.9f;
  reading.currentT = 8.0f;
  reading.power = dummyPowerKw;
  reading.powerR = dummyPowerKw / 3.0f;
  reading.powerS = dummyPowerKw / 3.0f;
  reading.powerT = dummyPowerKw / 3.0f;
  reading.powerAvg = dummyPowerKw / 3.0f;
  reading.energy = dummyEnergyKwh;
  reading.energyLwbp = dummyEnergyKwh * 0.75f;
  reading.energyWbp = dummyEnergyKwh * 0.25f;
  reading.activeTariffRate = 2;
  reading.powerFactor = 0.98f;
  reading.frequency = 50.0f;
  reading.hasGoodReading = true;
  reading.energyAvailable = true;
  reading.quality = "good";
  reading.error = "";
  reading.timestamp = epochMillis();
  setSlotPollResult(slotIndex, reading);

  Serial.printf("PM poll [%s]: source=dummy quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=available\n",
                slot.deviceId, reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency);
}

void pollPowerMeter() {
  pollPowerMeterSlot(0);
}

#else

#include <driver/gpio.h>

static uint16_t modbusCrc16(const uint8_t *data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (uint8_t bit = 0; bit < 8; bit++) {
      crc = (crc & 0x0001) ? ((crc >> 1) ^ 0xA001) : (crc >> 1);
    }
  }
  return crc;
}

// Robust Modbus RTU FC03 reader (1..16 registers) that scans past any
// leading/trailing RS485 bus-turnaround glitch bytes (e.g. 0x00) and requires
// an exact Slave ID + Function Code + Byte Count + CRC16 match.
static uint8_t readHoldingRegistersRobust(uint8_t slaveId, uint16_t wireAddr, uint8_t regCount,
                                          uint16_t *outRegs, uint8_t attempts = 3, uint16_t timeoutMs = 400) {
  if (regCount == 0 || regCount > 16) return ModbusMaster::ku8MBIllegalDataValue;
  if (attempts == 0) attempts = 1;
  const uint8_t expectedBytes = regCount * 2;
  const size_t expectedFrameLen = static_cast<size_t>(5 + expectedBytes);

  uint8_t req[8] = {
    slaveId, 0x03,
    static_cast<uint8_t>(wireAddr >> 8), static_cast<uint8_t>(wireAddr & 0xFF),
    0x00, regCount, 0x00, 0x00
  };
  const uint16_t reqCrc = modbusCrc16(req, 6);
  req[6] = static_cast<uint8_t>(reqCrc & 0xFF);
  req[7] = static_cast<uint8_t>(reqCrc >> 8);

  for (uint8_t attempt = 0; attempt < attempts; attempt++) {
    while (modbusSerial.available()) modbusSerial.read();

    if (RS485_DE_RE_PIN >= 0) {
      digitalWrite(RS485_DE_RE_PIN, HIGH);
      delayMicroseconds(300);
    }
    modbusSerial.write(req, sizeof(req));
    modbusSerial.flush();
    if (RS485_DE_RE_PIN >= 0) {
      delayMicroseconds(300);
      digitalWrite(RS485_DE_RE_PIN, LOW);
    }

    uint8_t rx[64];
    size_t rxLen = 0;
    const uint32_t startMs = millis();
    uint32_t lastByteMs = startMs;
    while (millis() - startMs < timeoutMs) {
      while (modbusSerial.available()) {
        const int b = modbusSerial.read();
        if (b >= 0 && rxLen < sizeof(rx)) {
          rx[rxLen++] = static_cast<uint8_t>(b);
        }
        lastByteMs = millis();
      }
      if (rxLen >= sizeof(rx)) break;
      // Stop early once we have a full frame and 25ms quiet after last byte.
      if (rxLen >= expectedFrameLen && millis() - lastByteMs >= 25) break;
      delay(1);
    }

    // 1. Scan for valid normal response: [slaveId, 0x03, expectedBytes, data..., crcL, crcH]
    for (size_t i = 0; i + expectedFrameLen <= rxLen; i++) {
      if (rx[i] == slaveId && rx[i + 1] == 0x03 && rx[i + 2] == expectedBytes) {
        const uint16_t calc = modbusCrc16(&rx[i], 3 + expectedBytes);
        const uint16_t got = static_cast<uint16_t>(rx[i + 3 + expectedBytes])
                           | (static_cast<uint16_t>(rx[i + 4 + expectedBytes]) << 8);
        if (calc == got) {
          for (uint8_t r = 0; r < regCount; r++) {
            outRegs[r] = (static_cast<uint16_t>(rx[i + 3 + r * 2]) << 8) | rx[i + 4 + r * 2];
          }
          return ModbusMaster::ku8MBSuccess;
        }
      }
    }

    // 2. Scan for valid Modbus exception frame: [slaveId, 0x83, excCode, crcL, crcH]
    for (size_t i = 0; i + 5 <= rxLen; i++) {
      if (rx[i] == slaveId && rx[i + 1] == 0x83) {
        const uint16_t calc = modbusCrc16(&rx[i], 3);
        const uint16_t got = static_cast<uint16_t>(rx[i + 3]) | (static_cast<uint16_t>(rx[i + 4]) << 8);
        if (calc == got) {
          return rx[i + 2];
        }
      }
    }

    if (attempt + 1 < attempts) delay(60);
  }
  return ModbusMaster::ku8MBResponseTimedOut;
}

static uint8_t readHolding2RegistersRobust(uint8_t slaveId, uint16_t wireAddr, uint16_t outRegs[2],
                                           uint8_t attempts = 3, uint16_t timeoutMs = 400) {
  return readHoldingRegistersRobust(slaveId, wireAddr, 2, outRegs, attempts, timeoutMs);
}

static bool readFloat32Block(uint8_t slaveId, uint16_t startDocAddress, uint8_t floatCount,
                             float *valuesOut, uint8_t &status) {
  if (floatCount == 0 || floatCount > 8) {
    status = ModbusMaster::ku8MBIllegalDataValue;
    return false;
  }
  uint16_t registers[16] = { 0 };
  const uint8_t result = readHoldingRegistersRobust(
    slaveId,
    docToWireAddress(startDocAddress),
    floatCount * 2,
    registers
  );
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    for (uint8_t i = 0; i < floatCount; i++) valuesOut[i] = NAN;
    return false;
  }

  bool anyValid = false;
  for (uint8_t i = 0; i < floatCount; i++) {
    const float decoded = decodeFloat32Registers(&registers[i * 2]);
    if (isUsable(decoded)) {
      valuesOut[i] = decoded;
      anyValid = true;
    } else {
      valuesOut[i] = NAN;
    }
  }
  if (!anyValid) {
    status = 0xFE;
    return false;
  }
  return true;
}

static bool readInt64EnergyKwh(uint8_t slaveId, uint16_t documentationAddress, float &value, uint8_t &status) {
  uint16_t registers[4] = { 0, 0, 0, 0 };
  const uint8_t result = readHoldingRegistersRobust(
    slaveId,
    docToWireAddress(documentationAddress),
    4,
    registers
  );
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  if (!decodeInt64WhToKwh(registers, value) || !isUsable(value)) {
    value = NAN;
    status = 0xFE;
    return false;
  }
  return true;
}

static bool readMultiTariffLwbpWbp(uint8_t slaveId, float &lwbpKwh, float &wbpKwh, int &activeRate) {
  lwbpKwh = NAN;
  wbpKwh = NAN;
  activeRate = -1;

  // Read TOU/MT Active Rate (doc 4191, INT16U: 0 = off, 1 = Rate 1/WBP, 2 = Rate 2/LWBP)
  uint16_t rateReg[1] = { 0 };
  if (readHoldingRegistersRobust(slaveId, docToWireAddress(4191), 1, rateReg)
      == ModbusMaster::ku8MBSuccess) {
    if (rateReg[0] <= 8) {
      activeRate = static_cast<int>(rateReg[0]);
    }
  }

  // Primary: universal Schneider INT64 Wh registers 4196 (Rate 1 = WBP) & 4200 (Rate 2 = LWBP)
  uint16_t tariffRegs[8] = { 0 };
  if (readHoldingRegistersRobust(slaveId, docToWireAddress(4196), 8, tariffRegs)
      == ModbusMaster::ku8MBSuccess) {
    const bool r1Ok = decodeInt64WhToKwh(&tariffRegs[0], wbpKwh) && isUsable(wbpKwh);
    const bool r2Ok = decodeInt64WhToKwh(&tariffRegs[4], lwbpKwh) && isUsable(lwbpKwh);
    if (!r1Ok) wbpKwh = NAN;
    if (!r2Ok) lwbpKwh = NAN;
    if (r1Ok || r2Ok) return true;
  }

  // Fallback: FLOAT32 kWh registers 4800 (Rate 1 = WBP) & 4802 (Rate 2 = LWBP) on newer firmware
  uint8_t fallbackStatus = ModbusMaster::ku8MBSuccess;
  float fallbackVals[2] = { NAN, NAN };
  if (readFloat32Block(slaveId, 4800, 2, fallbackVals, fallbackStatus)) {
    wbpKwh = fallbackVals[0];
    lwbpKwh = fallbackVals[1];
    return true;
  }

  return false;
}

static bool readFloat32(uint8_t slaveId, uint16_t documentationAddress, float &value, uint8_t &status,
                        uint8_t attempts = 3, uint16_t timeoutMs = 400) {
  uint16_t registers[2] = { 0, 0 };
  const uint8_t result = readHolding2RegistersRobust(slaveId, docToWireAddress(documentationAddress),
                                                     registers, attempts, timeoutMs);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  value = decodeFloat32Registers(registers);
  if (!isUsable(value)) {
    value = NAN;
    status = 0xFE;
    return false;
  }
  return true;
}

static bool readPowerFactor(uint8_t slaveId, const MeterRegisterProfile &profile, float &value, uint8_t &status) {
  uint16_t registers[2] = { 0, 0 };
  const uint8_t result = readHolding2RegistersRobust(slaveId, docToWireAddress(profile.powerFactorDocAddress), registers);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  if (!decodeFourQuadrantPowerFactor(registers, value)) {
    status = 0xFE;
    return false;
  }
  return true;
}

static String probeRawModbusFrame(uint8_t slaveId, uint16_t documentationAddress) {
  const uint16_t wireAddr = docToWireAddress(documentationAddress);
  uint8_t req[8] = {
    slaveId, 0x03,
    static_cast<uint8_t>(wireAddr >> 8), static_cast<uint8_t>(wireAddr & 0xFF),
    0x00, 0x02, 0x00, 0x00
  };
  const uint16_t crc = modbusCrc16(req, 6);
  req[6] = static_cast<uint8_t>(crc & 0xFF);
  req[7] = static_cast<uint8_t>(crc >> 8);

  while (modbusSerial.available()) modbusSerial.read();
  const int rxPre = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));

  if (RS485_DE_RE_PIN >= 0) {
    digitalWrite(RS485_DE_RE_PIN, HIGH);
    delayMicroseconds(500);
  }
  modbusSerial.write(req, sizeof(req));
  modbusSerial.flush();
  if (RS485_DE_RE_PIN >= 0) {
    delayMicroseconds(600);
    digitalWrite(RS485_DE_RE_PIN, LOW);
  }

  uint8_t rxBuf[16];
  size_t rxLen = 0;
  int prevLvl = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));
  const int rxPost = prevLvl;
  uint32_t rxEdges = 0;
  uint32_t rxLow = 0;
  uint32_t rxSamples = 0;
  const uint32_t startMs = millis();
  uint32_t lastByteMs = startMs;
  uint32_t lastYieldMs = startMs;
  while (millis() - startMs < 350) {
    const int curLvl = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));
    rxSamples++;
    if (curLvl == 0) rxLow++;
    if (curLvl != prevLvl) {
      rxEdges++;
      prevLvl = curLvl;
    }
    while (modbusSerial.available()) {
      const int b = modbusSerial.read();
      if (b >= 0 && rxLen < sizeof(rxBuf)) {
        rxBuf[rxLen++] = static_cast<uint8_t>(b);
      }
      lastByteMs = millis();
    }
    if (rxLen >= sizeof(rxBuf)) break;
    if (rxLen > 0 && millis() - lastByteMs >= 40) break;
    delayMicroseconds(10);
    if (millis() - lastYieldMs >= 20) {
      lastYieldMs = millis();
      yield();
    }
  }

  String out = " [";
  out += String(runtimePowerConfig.baudRate) + "/" + serialConfigName(runtimePowerConfig.serialConfig) + "/id" + String(slaveId);
  out += " rx:" + String(rxLen);
  if (rxLen > 0) {
    out += "(";
    for (size_t i = 0; i < rxLen; i++) {
      char h[4];
      snprintf(h, sizeof(h), i == 0 ? "%02x" : " %02x", rxBuf[i]);
      out += h;
    }
    out += ")";
  }
  char tail[64];
  const uint32_t loPct = rxSamples > 0 ? (rxLow * 100UL) / rxSamples : 0;
  snprintf(tail, sizeof(tail), " rx32=%d/%d e=%lu lo=%lu%%]",
           rxPre, rxPost, static_cast<unsigned long>(rxEdges), static_cast<unsigned long>(loPct));
  out += tail;
  return out;
}

void pollPowerMeterSlot(uint8_t slotIndex) {
  if (slotIndex >= MAX_MODBUS_SLAVES) return;
  SlaveSlot &slot = slaveSlots[slotIndex];
  const uint8_t slaveId = slot.slaveId;
  const MeterRegisterProfile &profile = meterRegisterProfile(runtimePowerConfig.meterProfile);

  PowerReading reading = slot.reading;
  reading.timestamp = epochMillis();
  reading.energyAvailable = false;
  reading.error = "";
  uint8_t status = ModbusMaster::ku8MBSuccess;
  uint8_t firstInstantaneousError = ModbusMaster::ku8MBSuccess;
  bool allInstantaneousGood = true;
  float value = NAN;

  // Undiscovered secondary slaves use a fast single-attempt probe (150 ms)
  // so unconnected slots never block polling and never create ghost RTDB entries.
  const bool fastProbe = !slot.isPrimary && !slot.discovered;
  bool fieldGood = readFloat32(slaveId, profile.voltageDocAddress, value, status,
                               fastProbe ? 1 : 3, fastProbe ? 150 : 400);
  if (fastProbe) {
    if (!fieldGood) {
      return;
    }
    slot.discovered = true;
    Serial.printf("Discovered Modbus slave id=%u -> %s\n",
                  static_cast<unsigned int>(slaveId), slot.deviceId);
  }

  if (!fieldGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.voltage = fieldGood ? value : NAN;
  if (!fieldGood
      && (status == ModbusMaster::ku8MBResponseTimedOut
          || status == ModbusMaster::ku8MBInvalidSlaveID
          || status == ModbusMaster::ku8MBInvalidCRC)) {
    slot.consecutiveFailures++;
    // Absorb a single transient multi-drop RS485 glitch if previous reading was good,
    // so brief EMI spikes don't flash false error banners in the dashboard.
    if (slot.reading.hasGoodReading && slot.consecutiveFailures < 2) {
      Serial.printf("PM poll [%s/id%u]: transient 0x%02X absorbed (%u/2)\n",
                    slot.deviceId, static_cast<unsigned int>(slaveId),
                    firstInstantaneousError, static_cast<unsigned int>(slot.consecutiveFailures));
      return;
    }
    // Meter link failed on first register; skip remaining timeouts so WiFi/Firebase/OTA stay responsive.
    reading.voltageRN = NAN;
    reading.voltageSN = NAN;
    reading.voltageTN = NAN;
    reading.voltageRS = NAN;
    reading.voltageST = NAN;
    reading.voltageTR = NAN;
    reading.voltageLLAvg = NAN;
    reading.current = NAN;
    reading.currentR = NAN;
    reading.currentS = NAN;
    reading.currentT = NAN;
    reading.power = NAN;
    reading.powerR = NAN;
    reading.powerS = NAN;
    reading.powerT = NAN;
    reading.powerAvg = NAN;
    reading.powerFactor = NAN;
    reading.frequency = NAN;
    reading.energy = NAN;
    reading.energyLwbp = NAN;
    reading.energyWbp = NAN;
    reading.activeTariffRate = -1;
    reading.energyAvailable = false;
    reading.hasGoodReading = false;
    reading.quality = "error";
    reading.error = String("Instantaneous read failed, Modbus status 0x")
                    + String(firstInstantaneousError, HEX)
                    + (slot.isPrimary ? probeRawModbusFrame(slaveId, profile.voltageDocAddress)
                                      : (String(" [id") + String(slaveId) + "]"));
    setSlotPollResult(slotIndex, reading);
    Serial.printf("PM poll [%s/id%u]: quality=%s err=%s\n",
                  slot.deviceId, static_cast<unsigned int>(slaveId),
                  reading.quality.c_str(), reading.error.c_str());
    return;
  }

  // Per-phase Voltage L-N (3028: R-N, 3030: S-N, 3032: T-N)
  uint8_t auxStatus = ModbusMaster::ku8MBSuccess;
  float vln[3] = { NAN, NAN, NAN };
  if (readFloat32Block(slaveId, 3028, 3, vln, auxStatus)) {
    reading.voltageRN = vln[0];
    reading.voltageSN = vln[1];
    reading.voltageTN = vln[2];
  } else {
    reading.voltageRN = NAN;
    reading.voltageSN = NAN;
    reading.voltageTN = NAN;
  }

  // Per-phase Voltage L-L (3020: R-S, 3022: S-T, 3024: T-R, 3026: L-L Avg)
  float vll[4] = { NAN, NAN, NAN, NAN };
  if (readFloat32Block(slaveId, 3020, 4, vll, auxStatus)) {
    reading.voltageRS = vll[0];
    reading.voltageST = vll[1];
    reading.voltageTR = vll[2];
    reading.voltageLLAvg = vll[3];
  } else {
    reading.voltageRS = NAN;
    reading.voltageST = NAN;
    reading.voltageTR = NAN;
    reading.voltageLLAvg = NAN;
  }

  fieldGood = readFloat32(slaveId, profile.currentDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.current = fieldGood ? value : NAN;

  // Per-phase Current (3000: R, 3002: S, 3004: T)
  float curr[3] = { NAN, NAN, NAN };
  if (readFloat32Block(slaveId, 3000, 3, curr, auxStatus)) {
    reading.currentR = curr[0];
    reading.currentS = curr[1];
    reading.currentT = curr[2];
  } else {
    reading.currentR = NAN;
    reading.currentS = NAN;
    reading.currentT = NAN;
  }

  // Active Power per-phase + Total (3054: R, 3056: S, 3058: T, 3060: Total)
  float pwr[4] = { NAN, NAN, NAN, NAN };
  bool powerBlockGood = readFloat32Block(slaveId, 3054, 4, pwr, status);
  if (powerBlockGood && isUsable(pwr[3])) {
    reading.powerR = pwr[0];
    reading.powerS = pwr[1];
    reading.powerT = pwr[2];
    reading.power = pwr[3];
    reading.powerAvg = pwr[3] / 3.0f;
    fieldGood = true;
  } else {
    reading.powerR = NAN;
    reading.powerS = NAN;
    reading.powerT = NAN;
    fieldGood = readFloat32(slaveId, profile.powerDocAddress, value, status);
    reading.power = fieldGood ? value : NAN;
    reading.powerAvg = fieldGood ? (value / 3.0f) : NAN;
  }
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;

  fieldGood = readPowerFactor(slaveId, profile, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.powerFactor = fieldGood ? value : NAN;
  fieldGood = readFloat32(slaveId, profile.frequencyDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.frequency = fieldGood ? value : NAN;

  if (profile.energyMode == EnergyRegisterMode::Float32) {
    uint8_t energyStatus = ModbusMaster::ku8MBSuccess;
    // Prefer universal Schneider INT64 Wh register 3204 (supported by all PM5100/PM5300/PM5500),
    // falling back to profile Float32 kWh register (2700).
    reading.energyAvailable = readInt64EnergyKwh(slaveId, 3204, reading.energy, energyStatus);
    if (!reading.energyAvailable) {
      reading.energyAvailable = readFloat32(slaveId, profile.energyDocAddress, reading.energy, energyStatus);
    }
    if (!reading.energyAvailable) {
      reading.energy = NAN;
      if (energyStatus == ModbusMaster::ku8MBResponseTimedOut) {
        reading.error = "Energy read timeout (0xE2); check RS485 connection";
      } else if (energyStatus == ModbusMaster::ku8MBIllegalDataAddress) {
        reading.error = "Energy register rejected (0x02); check meter map";
      } else if (energyStatus == ModbusMaster::ku8MBInvalidCRC) {
        reading.error = "Energy read CRC error (0xE3); check RS485 signal";
      } else {
        reading.error = String("Energy read failed, Modbus status 0x") + String(energyStatus, HEX);
      }
      Serial.printf("PM energy unavailable [%s/id%u]: doc 3204/%u status 0x%02X\n",
                    slot.deviceId, static_cast<unsigned int>(slaveId),
                    profile.energyDocAddress, energyStatus);
    }
    readMultiTariffLwbpWbp(slaveId, reading.energyLwbp, reading.energyWbp, reading.activeTariffRate);
  } else {
    reading.energy = NAN;
    reading.energyLwbp = NAN;
    reading.energyWbp = NAN;
    reading.activeTariffRate = -1;
  }

  reading.hasGoodReading = allInstantaneousGood;
  if (allInstantaneousGood) {
    slot.consecutiveFailures = 0;
  } else {
    slot.consecutiveFailures++;
    if (slot.reading.hasGoodReading && slot.consecutiveFailures < 2) {
      Serial.printf("PM poll [%s/id%u]: transient mid-poll 0x%02X absorbed (%u/2)\n",
                    slot.deviceId, static_cast<unsigned int>(slaveId),
                    firstInstantaneousError, static_cast<unsigned int>(slot.consecutiveFailures));
      return;
    }
  }
  reading.quality = allInstantaneousGood ? (reading.error.isEmpty() ? "good" : "degraded") : "error";
  if (!allInstantaneousGood) {
    reading.error = String("Instantaneous read failed, Modbus status 0x") + String(firstInstantaneousError, HEX);
  }
  setSlotPollResult(slotIndex, reading);

  Serial.printf("PM poll [%s/id%u]: quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=%s\n",
                slot.deviceId, static_cast<unsigned int>(slaveId),
                reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency, reading.energyAvailable ? "available" : "N/A");
}

void pollPowerMeter() {
  pollPowerMeterSlot(0);
}

#endif
