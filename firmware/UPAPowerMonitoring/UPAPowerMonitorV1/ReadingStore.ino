bool isUsable(float value) {
  return isfinite(value) && value > -1.0e30f && value < 1.0e30f;
}

void setSlotPollResult(uint8_t slotIndex, const PowerReading &reading) {
  if (slotIndex >= MAX_MODBUS_SLAVES) return;
  slaveSlots[slotIndex].reading = reading;
  slaveSlots[slotIndex].latestRevision++;
  if (slotIndex == 0) {
    lastReading = reading;
    latestRevision = slaveSlots[0].latestRevision;
  }
}

void setPollResult(const PowerReading &reading) {
  setSlotPollResult(0, reading);
}

static void writeOptionalFloat(JsonDocument &doc, const char *key, float value) {
  if (isUsable(value)) {
    doc[key] = value;
  } else {
    doc[key] = nullptr;
  }
}

void buildReadingJsonFor(const PowerReading &reading, JsonDocument &doc) {
  doc["timestamp"] = reading.timestamp;
  writeOptionalFloat(doc, "voltage", reading.voltage);
  writeOptionalFloat(doc, "voltageRN", reading.voltageRN);
  writeOptionalFloat(doc, "voltageSN", reading.voltageSN);
  writeOptionalFloat(doc, "voltageTN", reading.voltageTN);
  writeOptionalFloat(doc, "voltageRS", reading.voltageRS);
  writeOptionalFloat(doc, "voltageST", reading.voltageST);
  writeOptionalFloat(doc, "voltageTR", reading.voltageTR);
  writeOptionalFloat(doc, "voltageLLAvg", reading.voltageLLAvg);
  writeOptionalFloat(doc, "current", reading.current);
  writeOptionalFloat(doc, "currentR", reading.currentR);
  writeOptionalFloat(doc, "currentS", reading.currentS);
  writeOptionalFloat(doc, "currentT", reading.currentT);
  writeOptionalFloat(doc, "power", reading.power);
  writeOptionalFloat(doc, "powerR", reading.powerR);
  writeOptionalFloat(doc, "powerS", reading.powerS);
  writeOptionalFloat(doc, "powerT", reading.powerT);
  writeOptionalFloat(doc, "powerAvg", reading.powerAvg);
  writeOptionalFloat(doc, "energy", reading.energy);
  writeOptionalFloat(doc, "energyLwbp", reading.energyLwbp);
  writeOptionalFloat(doc, "energyWbp", reading.energyWbp);
  if (reading.activeTariffRate >= 0) {
    doc["activeTariffRate"] = reading.activeTariffRate;
  } else {
    doc["activeTariffRate"] = nullptr;
  }
  writeOptionalFloat(doc, "powerFactor", reading.powerFactor);
  writeOptionalFloat(doc, "frequency", reading.frequency);
  doc["quality"] = reading.quality;
  doc["error"] = reading.error;
}

void buildReadingJson(JsonDocument &doc) {
  buildReadingJsonFor(lastReading, doc);
}
