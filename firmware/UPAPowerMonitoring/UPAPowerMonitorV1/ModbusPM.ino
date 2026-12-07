#if UPA_PM_READING_MODE == UPA_PM_READING_MODE_DUMMY

static uint32_t dummyLastSampleAt = 0;
static float dummyEnergyKwh = 1234.5f;

void pollPowerMeter() {
  const uint32_t now = millis();
  const uint32_t elapsedMs = dummyLastSampleAt == 0 ? 0 : now - dummyLastSampleAt;
  dummyLastSampleAt = now;

  constexpr float dummyPowerKw = 1.75f;
  dummyEnergyKwh += dummyPowerKw * static_cast<float>(elapsedMs) / 3600000.0f;

  PowerReading reading;
  reading.voltage = 220.0f;
  reading.current = 8.0f;
  reading.power = dummyPowerKw;
  reading.energy = dummyEnergyKwh;
  reading.powerFactor = 0.98f;
  reading.frequency = 50.0f;
  reading.hasGoodReading = true;
  reading.energyAvailable = true;
  reading.quality = "good";
  reading.error = "";
  reading.timestamp = epochMillis();
  setPollResult(reading);

  Serial.printf("PM poll: source=dummy quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=available\n",
                reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency);
}

#else

static bool readFloat32(uint16_t documentationAddress, float &value, uint8_t &status) {
  const uint8_t result = modbus.readHoldingRegisters(docToWireAddress(documentationAddress), 2);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  uint16_t registers[2] = { modbus.getResponseBuffer(0), modbus.getResponseBuffer(1) };
  value = decodeFloat32Registers(registers);
  if (!isUsable(value)) {
    value = NAN;
    status = 0xFE;
    return false;
  }
  return true;
}

static bool readPowerFactor(const MeterRegisterProfile &profile, float &value, uint8_t &status) {
  const uint8_t result = modbus.readHoldingRegisters(docToWireAddress(profile.powerFactorDocAddress), 2);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  uint16_t registers[2] = { modbus.getResponseBuffer(0), modbus.getResponseBuffer(1) };
  if (!decodeFourQuadrantPowerFactor(registers, value)) {
    status = 0xFE;
    return false;
  }
  return true;
}

static uint16_t modbusCrc16(const uint8_t *data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (uint8_t bit = 0; bit < 8; bit++) {
      if (crc & 0x0001) {
        crc = (crc >> 1) ^ 0xA001;
      } else {
        crc >>= 1;
      }
    }
  }
  return crc;
}

static String probeRawModbusFrame(uint8_t slaveId, uint16_t documentationAddress) {
  const uint16_t wireAddr = docToWireAddress(documentationAddress);
  uint8_t req[8];
  req[0] = slaveId;
  req[1] = 0x03;
  req[2] = static_cast<uint8_t>(wireAddr >> 8);
  req[3] = static_cast<uint8_t>(wireAddr & 0xFF);
  req[4] = 0x00;
  req[5] = 0x02;
  const uint16_t crc = modbusCrc16(req, 6);
  req[6] = static_cast<uint8_t>(crc & 0xFF);
  req[7] = static_cast<uint8_t>(crc >> 8);

  while (modbusSerial.available()) modbusSerial.read();

  if (RS485_DE_RE_PIN >= 0) {
    digitalWrite(RS485_DE_RE_PIN, HIGH);
    delayMicroseconds(150);
  }
  modbusSerial.write(req, sizeof(req));
  modbusSerial.flush();
  if (RS485_DE_RE_PIN >= 0) {
    delayMicroseconds(150);
    digitalWrite(RS485_DE_RE_PIN, LOW);
    delayMicroseconds(100);
  }

  uint8_t preBuf[8];
  size_t preLen = 0;
  while (modbusSerial.available()) {
    const int b = modbusSerial.read();
    if (b >= 0 && preLen < sizeof(preBuf)) {
      preBuf[preLen++] = static_cast<uint8_t>(b);
    }
  }

  uint8_t rxBuf[16];
  size_t rxLen = 0;
  const uint32_t startMs = millis();
  uint32_t lastByteMs = startMs;
  while (millis() - startMs < 450) {
    if (modbusSerial.available()) {
      const int b = modbusSerial.read();
      if (b >= 0 && rxLen < sizeof(rxBuf)) {
        rxBuf[rxLen++] = static_cast<uint8_t>(b);
      }
      lastByteMs = millis();
      if (rxLen >= sizeof(rxBuf)) break;
    } else if (rxLen > 0 && millis() - lastByteMs >= 40) {
      break;
    } else {
      delay(1);
    }
  }

  String out = " [";
  if (preLen > 0) {
    out += "pre:";
    out += String(preLen);
    out += "(";
    for (size_t i = 0; i < preLen; i++) {
      char h[4];
      snprintf(h, sizeof(h), i == 0 ? "%02x" : " %02x", preBuf[i]);
      out += h;
    }
    out += ") ";
  }
  out += "rx:";
  out += String(rxLen);
  if (rxLen > 0) {
    out += " ";
    for (size_t i = 0; i < rxLen; i++) {
      char h[4];
      snprintf(h, sizeof(h), i == 0 ? "%02x" : " %02x", rxBuf[i]);
      out += h;
    }
  }
  out += "]";
  return out;
}

void pollPowerMeter() {
  const MeterRegisterProfile &profile = meterRegisterProfile(runtimePowerConfig.meterProfile);
  PowerReading reading = lastReading;
  reading.timestamp = epochMillis();
  reading.energyAvailable = false;
  reading.error = "";
  uint8_t status = ModbusMaster::ku8MBSuccess;
  uint8_t firstInstantaneousError = ModbusMaster::ku8MBSuccess;
  bool allInstantaneousGood = true;
  float value = NAN;

  bool fieldGood = readFloat32(profile.voltageDocAddress, value, status);
  if (!fieldGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.voltage = fieldGood ? value : NAN;
  if (!fieldGood
      && (status == ModbusMaster::ku8MBResponseTimedOut
          || status == ModbusMaster::ku8MBInvalidSlaveID
          || status == ModbusMaster::ku8MBInvalidCRC)) {
    // Meter link failed on first register; run one short raw RS485 probe for
    // diagnostics and skip remaining 5 timeouts so WiFi/Firebase/OTA stay responsive.
    const String rawDiag = probeRawModbusFrame(runtimePowerConfig.modbusSlaveId, profile.voltageDocAddress);
    reading.current = NAN;
    reading.power = NAN;
    reading.powerFactor = NAN;
    reading.frequency = NAN;
    reading.energy = NAN;
    reading.energyAvailable = false;
    reading.hasGoodReading = false;
    reading.quality = "error";
    reading.error = String("Instantaneous read failed, Modbus status 0x")
                    + String(firstInstantaneousError, HEX)
                    + rawDiag;
    setPollResult(reading);
    Serial.printf("PM poll: quality=%s err=%s\n",
                  reading.quality.c_str(), reading.error.c_str());
    return;
  }
  fieldGood = readFloat32(profile.currentDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.current = fieldGood ? value : NAN;
  fieldGood = readFloat32(profile.powerDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.power = fieldGood ? value : NAN;
  fieldGood = readPowerFactor(profile, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.powerFactor = fieldGood ? value : NAN;
  fieldGood = readFloat32(profile.frequencyDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.frequency = fieldGood ? value : NAN;

  if (profile.energyMode == EnergyRegisterMode::Float32) {
    uint8_t energyStatus = ModbusMaster::ku8MBSuccess;
    reading.energyAvailable = readFloat32(profile.energyDocAddress, reading.energy, energyStatus);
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
      Serial.printf("PM energy unavailable: doc %u wire %u status 0x%02X\n",
                    profile.energyDocAddress, docToWireAddress(profile.energyDocAddress), energyStatus);
    }
  } else {
    reading.energy = NAN;
  }

  reading.hasGoodReading = allInstantaneousGood;
  reading.quality = allInstantaneousGood ? (reading.error.isEmpty() ? "good" : "degraded") : "error";
  if (!allInstantaneousGood) {
    reading.error = String("Instantaneous read failed, Modbus status 0x") + String(firstInstantaneousError, HEX);
  }
  setPollResult(reading);

  Serial.printf("PM poll: quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=%s\n",
                reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency, reading.energyAvailable ? "available" : "N/A");
}

#endif
