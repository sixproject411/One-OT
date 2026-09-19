bool isUsable(float value) {
  return isfinite(value) && value > -1.0e30f && value < 1.0e30f;
}

void setPollResult(const PowerReading &reading) {
  lastReading = reading;
  latestRevision++;
}

void buildReadingJson(JsonDocument &doc) {
  doc["timestamp"] = lastReading.timestamp;
  if (isUsable(lastReading.voltage)) {
    doc["voltage"] = lastReading.voltage;
  } else {
    doc["voltage"] = nullptr;
  }
  if (isUsable(lastReading.current)) {
    doc["current"] = lastReading.current;
  } else {
    doc["current"] = nullptr;
  }
  if (isUsable(lastReading.power)) {
    doc["power"] = lastReading.power;
  } else {
    doc["power"] = nullptr;
  }
  if (isUsable(lastReading.energy)) {
    doc["energy"] = lastReading.energy;
  } else {
    doc["energy"] = nullptr;
  }
  if (isUsable(lastReading.powerFactor)) {
    doc["powerFactor"] = lastReading.powerFactor;
  } else {
    doc["powerFactor"] = nullptr;
  }
  if (isUsable(lastReading.frequency)) {
    doc["frequency"] = lastReading.frequency;
  } else {
    doc["frequency"] = nullptr;
  }
  doc["quality"] = lastReading.quality;
  doc["error"] = lastReading.error;
}
