#if defined(ENABLE_ONLINE_MODE)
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
#endif

void loadSettings() {
  countThreshold = preferences.getInt("countThreshold", DEFAULT_COUNT_THRESHOLD);
  sensorDebounceMs = preferences.getInt("sensorDebounceMs", DEFAULT_SENSOR_DEBOUNCE_MS);
  displayBrightness = preferences.getInt("displayBrightness", DEFAULT_DISPLAY_BRIGHTNESS);
  delayBeforeSort = preferences.getInt("delayBeforeSort", DEFAULT_DELAY_BEFORE_SORT);
  delayAfterSort = preferences.getInt("delayAfterSort", DEFAULT_DELAY_AFTER_SORT);
  delayBeforeHome = preferences.getInt("delayBeforeHome", DEFAULT_DELAY_BEFORE_HOME);
  delayAfterHome = preferences.getInt("delayAfterHome", DEFAULT_DELAY_AFTER_HOME);

#if CONTROL_MODE == "servo"
  servoHomeAngle = preferences.getInt("servoHomeAngle", DEFAULT_SERVO_HOME_ANGLE);
  servoSortAngle = preferences.getInt("servoSortAngle", DEFAULT_SERVO_SORT_ANGLE);
  
#elif CONTROL_MODE == "pneumatic"
  invertOutput = preferences.getBool("invertOutput", DEFAULT_INVERT_OUTPUT);
#endif

  Serial.println("DEBUG: Settings loaded from NVS");
  Serial.print("DEBUG: Control mode: ");
  Serial.println(CONTROL_MODE);
}

void saveSettings() {
  preferences.putInt("countThreshold", countThreshold);
  preferences.putInt("sensorDebounceMs", sensorDebounceMs);
  preferences.putInt("displayBrightness", displayBrightness);
  preferences.putInt("delayBeforeSort", delayBeforeSort);
  preferences.putInt("delayAfterSort", delayAfterSort);
  preferences.putInt("delayBeforeHome", delayBeforeHome);
  preferences.putInt("delayAfterHome", delayAfterHome);

#if CONTROL_MODE == "servo"
  preferences.putInt("servoHomeAngle", servoHomeAngle);
  preferences.putInt("servoSortAngle", servoSortAngle);
  
#elif CONTROL_MODE == "pneumatic"
  preferences.putBool("invertOutput", invertOutput);
#endif

  Serial.println("DEBUG: Settings saved to NVS");
}

void resetToDefaults() {
  countThreshold = DEFAULT_COUNT_THRESHOLD;
  sensorDebounceMs = DEFAULT_SENSOR_DEBOUNCE_MS;
  displayBrightness = DEFAULT_DISPLAY_BRIGHTNESS;
  delayBeforeSort = DEFAULT_DELAY_BEFORE_SORT;
  delayAfterSort = DEFAULT_DELAY_AFTER_SORT;
  delayBeforeHome = DEFAULT_DELAY_BEFORE_HOME;
  delayAfterHome = DEFAULT_DELAY_AFTER_HOME;

#if CONTROL_MODE == "servo"
  servoHomeAngle = DEFAULT_SERVO_HOME_ANGLE;
  servoSortAngle = DEFAULT_SERVO_SORT_ANGLE;
  servoDirection = true;
  
#elif CONTROL_MODE == "pneumatic"
  invertOutput = DEFAULT_INVERT_OUTPUT;
#endif

  saveSettings();
  display.setBrightness(displayBrightness);
  Serial.println("DEBUG: Settings reset to defaults");
}

void applySettings(int threshold, int homeAngle, int sortAngle, int debounce, int brightness, int dBeforeSort, int dAfterSort, int dBeforeHome, int dAfterHome) {
  countThreshold = threshold;
  servoHomeAngle = homeAngle;
  servoSortAngle = sortAngle;
  sensorDebounceMs = debounce;
  displayBrightness = brightness;
  delayBeforeSort = dBeforeSort;
  delayAfterSort = dAfterSort;
  delayBeforeHome = dBeforeHome;
  delayAfterHome = dAfterHome;
}
