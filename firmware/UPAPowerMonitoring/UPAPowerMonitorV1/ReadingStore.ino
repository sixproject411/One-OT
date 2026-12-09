bool isUsable(float value) {
  return isfinite(value) && value > -1.0e30f && value < 1.0e30f;
}

void setPollResult(const PowerReading &reading) {
  lastReading = reading;
  latestRevision++;
}

static void writeOptionalFloat(JsonDocument &doc, const char *key, float value) {
  if (isUsable(value)) {
    doc[key] = value;
  } else {
    doc[key] = nullptr;
  }
}

void buildReadingJson(JsonDocument &doc) {
  doc["timestamp"] = lastReading.timestamp;
  writeOptionalFloat(doc, "voltage", lastReading.voltage);
  writeOptionalFloat(doc, "voltageRN", lastReading.voltageRN);
  writeOptionalFloat(doc, "voltageSN", lastReading.voltageSN);
  writeOptionalFloat(doc, "voltageTN", lastReading.voltageTN);
  writeOptionalFloat(doc, "voltageRS", lastReading.voltageRS);
  writeOptionalFloat(doc, "voltageST", lastReading.voltageST);
  writeOptionalFloat(doc, "voltageTR", lastReading.voltageTR);
  writeOptionalFloat(doc, "voltageLLAvg", lastReading.voltageLLAvg);
  writeOptionalFloat(doc, "current", lastReading.current);
  writeOptionalFloat(doc, "currentR", lastReading.currentR);
  writeOptionalFloat(doc, "currentS", lastReading.currentS);
  writeOptionalFloat(doc, "currentT", lastReading.currentT);
  writeOptionalFloat(doc, "power", lastReading.power);
  writeOptionalFloat(doc, "powerR", lastReading.powerR);
  writeOptionalFloat(doc, "powerS", lastReading.powerS);
  writeOptionalFloat(doc, "powerT", lastReading.powerT);
  writeOptionalFloat(doc, "powerAvg", lastReading.powerAvg);
  writeOptionalFloat(doc, "energy", lastReading.energy);
  writeOptionalFloat(doc, "energyLwbp", lastReading.energyLwbp);
  writeOptionalFloat(doc, "energyWbp", lastReading.energyWbp);
  if (lastReading.activeTariffRate >= 0) {
    doc["activeTariffRate"] = lastReading.activeTariffRate;
  } else {
    doc["activeTariffRate"] = nullptr;
  }
  writeOptionalFloat(doc, "powerFactor", lastReading.powerFactor);
  writeOptionalFloat(doc, "frequency", lastReading.frequency);
  doc["quality"] = lastReading.quality;
  doc["error"] = lastReading.error;
}
