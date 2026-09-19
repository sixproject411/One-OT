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

static bool readPowerFactor(float &value, uint8_t &status) {
  const uint8_t result = modbus.readHoldingRegisters(docToWireAddress(POWER_FACTOR_DOC_ADDRESS), 2);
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

void pollPowerMeter() {
  PowerReading reading = lastReading;
  reading.timestamp = epochMillis();
  reading.energyAvailable = false;
  reading.error = "";
  uint8_t status = ModbusMaster::ku8MBSuccess;
  uint8_t firstInstantaneousError = ModbusMaster::ku8MBSuccess;
  bool allInstantaneousGood = true;
  float value = NAN;

  bool fieldGood = readFloat32(VOLTAGE_DOC_ADDRESS, value, status);
  if (!fieldGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.voltage = fieldGood ? value : NAN;
  fieldGood = readFloat32(CURRENT_DOC_ADDRESS, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.current = fieldGood ? value : NAN;
  fieldGood = readFloat32(POWER_DOC_ADDRESS, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.power = fieldGood ? value : NAN;
  fieldGood = readPowerFactor(value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.powerFactor = fieldGood ? value : NAN;
  fieldGood = readFloat32(FREQUENCY_DOC_ADDRESS, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.frequency = fieldGood ? value : NAN;

  if (ENERGY_REGISTER_MODE == EnergyRegisterMode::Float32) {
    uint8_t energyStatus = ModbusMaster::ku8MBSuccess;
    reading.energyAvailable = readFloat32(ENERGY_REGISTER_DOC_ADDRESS, reading.energy, energyStatus);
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
                    ENERGY_REGISTER_DOC_ADDRESS, docToWireAddress(ENERGY_REGISTER_DOC_ADDRESS), energyStatus);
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
