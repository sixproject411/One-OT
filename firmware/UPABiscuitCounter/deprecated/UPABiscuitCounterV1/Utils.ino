String getIsoTimestamp() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    return "1970-01-01T00:00:00Z";
  }
  char timestamp[32];
  sprintf(timestamp, "%04d-%02d-%02dT%02d:%02d:%02dZ",
          timeinfo.tm_year + 1900, timeinfo.tm_mon + 1, timeinfo.tm_mday,
          timeinfo.tm_hour, timeinfo.tm_min, timeinfo.tm_sec);
  return String(timestamp);
}

void loadSettings() {
  countThreshold = preferences.getInt("countThreshold", DEFAULT_COUNT_THRESHOLD);
  servoHomeAngle = preferences.getInt("servoHomeAngle", DEFAULT_SERVO_HOME_ANGLE);
  servoSortAngle = preferences.getInt("servoSortAngle", DEFAULT_SERVO_SORT_ANGLE);
  sensorDebounceMs = preferences.getInt("sensorDebounceMs", DEFAULT_SENSOR_DEBOUNCE_MS);
  displayBrightness = preferences.getInt("displayBrightness", DEFAULT_DISPLAY_BRIGHTNESS);
  Serial.println("DEBUG: Settings loaded from NVS");
}

void saveSettings() {
  preferences.putInt("countThreshold", countThreshold);
  preferences.putInt("servoHomeAngle", servoHomeAngle);
  preferences.putInt("servoSortAngle", servoSortAngle);
  preferences.putInt("sensorDebounceMs", sensorDebounceMs);
  preferences.putInt("displayBrightness", displayBrightness);
  Serial.println("DEBUG: Settings saved to NVS");
}

void resetToDefaults() {
  countThreshold = DEFAULT_COUNT_THRESHOLD;
  servoHomeAngle = DEFAULT_SERVO_HOME_ANGLE;
  servoSortAngle = DEFAULT_SERVO_SORT_ANGLE;
  sensorDebounceMs = DEFAULT_SENSOR_DEBOUNCE_MS;
  displayBrightness = DEFAULT_DISPLAY_BRIGHTNESS;
  Serial.println("DEBUG: Settings reset to defaults");
  saveSettings();
}

void applySettings(int threshold, int homeAngle, int sortAngle, int debounce, int brightness) {
  countThreshold = threshold;
  servoHomeAngle = homeAngle;
  servoSortAngle = sortAngle;
  sensorDebounceMs = debounce;
  displayBrightness = brightness;
}
