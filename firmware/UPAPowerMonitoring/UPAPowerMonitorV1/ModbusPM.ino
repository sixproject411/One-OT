static float decodeFloat32(const uint16_t *registers) {
  const uint32_t bits = (static_cast<uint32_t>(registers[0]) << 16) | registers[1];
  float value;
  memcpy(&value, &bits, sizeof(value));
  return value;
}

static bool readFloat32(uint16_t documentationAddress, float &value, uint8_t &status) {
  const uint8_t result = modbus.readHoldingRegisters(docToWireAddress(documentationAddress), 2);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  uint16_t registers[2] = { modbus.getResponseBuffer(0), modbus.getResponseBuffer(1) };
  value = decodeFloat32(registers);
  if (!isUsable(value)) {
    value = NAN;
    status = 0xFE;
    return false;
  }
  return true;
}

void pollPowerMeter() {
  PowerReading reading = lastReading;
  reading.timestamp = millis();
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
  fieldGood = readFloat32(POWER_FACTOR_DOC_ADDRESS, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.powerFactor = fieldGood ? value : NAN;
  fieldGood = readFloat32(FREQUENCY_DOC_ADDRESS, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.frequency = fieldGood ? value : NAN;

  if (ENERGY_REGISTER_MODE == EnergyRegisterMode::PM53Float32) {
    uint8_t energyStatus = ModbusMaster::ku8MBSuccess;
    reading.energyAvailable = readFloat32(ENERGY_REGISTER_DOC_ADDRESS, reading.energy, energyStatus);
    if (!reading.energyAvailable) {
      reading.energy = NAN;
      reading.error = "Energy register unsupported or unreadable";
      Serial.printf("PM energy unavailable: doc %u wire %u status 0x%02X\n",
                    ENERGY_REGISTER_DOC_ADDRESS, docToWireAddress(ENERGY_REGISTER_DOC_ADDRESS), energyStatus);
    }
  } else {
    reading.energy = NAN;
  }

  reading.hasGoodReading = lastReading.hasGoodReading || allInstantaneousGood;
  reading.quality = allInstantaneousGood ? (reading.error.isEmpty() ? "good" : "degraded") : "error";
  if (!allInstantaneousGood) {
    reading.error = String("Instantaneous read failed, Modbus status 0x") + String(firstInstantaneousError, HEX);
  }
  setPollResult(reading);

  Serial.printf("PM poll: quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=%s\n",
                reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency, reading.energyAvailable ? "available" : "N/A");
}
