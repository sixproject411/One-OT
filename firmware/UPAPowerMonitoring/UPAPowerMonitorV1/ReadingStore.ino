bool isUsable(float value) {
  return isfinite(value) && value > -1.0e30f && value < 1.0e30f;
}

void setPollResult(const PowerReading &reading) {
  lastReading = reading;
}

void buildReadingJson(JsonDocument &doc) {
  doc["timestamp"] = lastReading.timestamp;
  doc["voltage"] = isUsable(lastReading.voltage) ? lastReading.voltage : nullptr;
  doc["current"] = isUsable(lastReading.current) ? lastReading.current : nullptr;
  doc["power"] = isUsable(lastReading.power) ? lastReading.power : nullptr;
  doc["energy"] = isUsable(lastReading.energy) ? lastReading.energy : nullptr;
  doc["powerFactor"] = isUsable(lastReading.powerFactor) ? lastReading.powerFactor : nullptr;
  doc["frequency"] = isUsable(lastReading.frequency) ? lastReading.frequency : nullptr;
  doc["quality"] = lastReading.quality;
  doc["error"] = lastReading.error;
}
