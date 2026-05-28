void setDefaultTimerConfig() {
  trayHoldMs = DEFAULT_TRAY_HOLD_MS;
  warningThresholds[0] = DEFAULT_WARN_THRESHOLD_1_MS;
  warningThresholds[1] = DEFAULT_WARN_THRESHOLD_2_MS;
  warningThresholds[2] = DEFAULT_WARN_THRESHOLD_3_MS;
  warningThresholds[3] = DEFAULT_WARN_THRESHOLD_4_MS;
  warningThresholds[4] = DEFAULT_WARN_THRESHOLD_5_MS;
}

bool isTimerConfigValid(unsigned long holdMs, unsigned long warn1Ms, unsigned long warn2Ms, unsigned long warn3Ms, unsigned long warn4Ms, unsigned long warn5Ms, String &error) {
  if (warn1Ms == 0UL) {
    error = "warnThreshold1Ms must be greater than 0";
    return false;
  }

  if (warn2Ms <= warn1Ms) {
    error = "warnThreshold2Ms must be greater than warnThreshold1Ms";
    return false;
  }

  if (warn3Ms <= warn2Ms) {
    error = "warnThreshold3Ms must be greater than warnThreshold2Ms";
    return false;
  }

  if (warn4Ms <= warn3Ms) {
    error = "warnThreshold4Ms must be greater than warnThreshold3Ms";
    return false;
  }

  if (warn5Ms <= warn4Ms) {
    error = "warnThreshold5Ms must be greater than warnThreshold4Ms";
    return false;
  }

  if (holdMs <= warn5Ms) {
    error = "trayHoldMs must be greater than warnThreshold5Ms";
    return false;
  }

  error = "";
  return true;
}

void applyTimerConfig(unsigned long holdMs, unsigned long warn1Ms, unsigned long warn2Ms, unsigned long warn3Ms, unsigned long warn4Ms, unsigned long warn5Ms) {
  trayHoldMs = holdMs;
  warningThresholds[0] = warn1Ms;
  warningThresholds[1] = warn2Ms;
  warningThresholds[2] = warn3Ms;
  warningThresholds[3] = warn4Ms;
  warningThresholds[4] = warn5Ms;
}

bool isSensorConfigValid(unsigned long sendIntervalMs, unsigned long dhtReadIntervalMs, uint16_t detectThresholdRaw, unsigned long debounceMs, bool invert1, bool invert2, String &error) {
  if (sendIntervalMs < 500UL || sendIntervalMs > 60000UL) {
    error = "sendIntervalMs must be 500-60000";
    return false;
  }
  if (dhtReadIntervalMs < 1000UL || dhtReadIntervalMs > 60000UL) {
    error = "dhtReadIntervalMs must be 1000-60000";
    return false;
  }
  if (detectThresholdRaw > 4095) {
    error = "detectThresholdRaw must be 0-4095";
    return false;
  }
  if (debounceMs < 10UL || debounceMs > 5000UL) {
    error = "debounceMs must be 10-5000";
    return false;
  }
  (void) invert1;
  (void) invert2;
  error = "";
  return true;
}

void applySensorConfig(unsigned long sendIvl, unsigned long dhtIvl, uint16_t detThr, unsigned long debMs, bool invert1, bool invert2) {
  nodeSendIntervalMs = sendIvl;
  dhtReadIntervalMs = dhtIvl;
  trayDetectThresholdRaw = detThr;
  sensorDebounceMs = debMs;
  sensorInvert1 = invert1;
  sensorInvert2 = invert2;
}

void saveSensorConfig() {
  configPrefs.begin("upa-config", false);
  configPrefs.putULong("sendIvl", nodeSendIntervalMs);
  configPrefs.putULong("dhtIvl", dhtReadIntervalMs);
  configPrefs.putULong("detThr", trayDetectThresholdRaw);
  configPrefs.putULong("debMs", sensorDebounceMs);
  configPrefs.putBool("inv1", sensorInvert1);
  configPrefs.putBool("inv2", sensorInvert2);
  configPrefs.end();
}

void saveTimerConfig() {
  configPrefs.begin("upa-config", false);
  configPrefs.putULong("holdMs", trayHoldMs);
  configPrefs.putULong("warn1Ms", warningThresholds[0]);
  configPrefs.putULong("warn2Ms", warningThresholds[1]);
  configPrefs.putULong("warn3Ms", warningThresholds[2]);
  configPrefs.putULong("warn4Ms", warningThresholds[3]);
  configPrefs.putULong("warn5Ms", warningThresholds[4]);
  configPrefs.end();
}

void saveBootCount() {
  configPrefs.begin("upa-config", false);
  configPrefs.putULong("bootCount", bootCount);
  configPrefs.end();
}

void resetTimerConfigToDefaults() {
  setDefaultTimerConfig();
  saveTimerConfig();
}

void initConfig() {
  configPrefs.begin("upa-config", true);
  bootCount = configPrefs.getULong("bootCount", 0UL);
  trayHoldMs = configPrefs.getULong("holdMs", DEFAULT_TRAY_HOLD_MS);
  warningThresholds[0] = configPrefs.getULong("warn1Ms", DEFAULT_WARN_THRESHOLD_1_MS);
  warningThresholds[1] = configPrefs.getULong("warn2Ms", DEFAULT_WARN_THRESHOLD_2_MS);
  warningThresholds[2] = configPrefs.getULong("warn3Ms", DEFAULT_WARN_THRESHOLD_3_MS);
  warningThresholds[3] = configPrefs.getULong("warn4Ms", DEFAULT_WARN_THRESHOLD_4_MS);
  warningThresholds[4] = configPrefs.getULong("warn5Ms", DEFAULT_WARN_THRESHOLD_5_MS);
  nodeSendIntervalMs = configPrefs.getULong("sendIvl", NODE_SEND_INTERVAL_MS);
  dhtReadIntervalMs = configPrefs.getULong("dhtIvl", DHT_READ_INTERVAL_MS);
  trayDetectThresholdRaw = static_cast<uint16_t>(configPrefs.getULong("detThr", TRAY_DETECT_THRESHOLD_RAW));
  sensorDebounceMs = configPrefs.getULong("debMs", SENSOR_DEBOUNCE_MS);
  sensorInvert1 = configPrefs.getBool("inv1", DEFAULT_SENSOR_INVERT_1);
  sensorInvert2 = configPrefs.getBool("inv2", DEFAULT_SENSOR_INVERT_2);
  configPrefs.end();

  {
    String error;
    if (!isTimerConfigValid(trayHoldMs, warningThresholds[0], warningThresholds[1], warningThresholds[2], warningThresholds[3], warningThresholds[4], error)) {
      resetTimerConfigToDefaults();
    }
  }

  {
    String error;
    if (!isSensorConfigValid(nodeSendIntervalMs, dhtReadIntervalMs, trayDetectThresholdRaw, sensorDebounceMs, sensorInvert1, sensorInvert2, error)) {
      nodeSendIntervalMs = NODE_SEND_INTERVAL_MS;
      dhtReadIntervalMs = DHT_READ_INTERVAL_MS;
      trayDetectThresholdRaw = TRAY_DETECT_THRESHOLD_RAW;
      sensorDebounceMs = SENSOR_DEBOUNCE_MS;
      sensorInvert1 = DEFAULT_SENSOR_INVERT_1;
      sensorInvert2 = DEFAULT_SENSOR_INVERT_2;
    }
  }
}

String getResetReasonString(uint8_t reason) {
  switch (reason) {
    case ESP_RST_POWERON: return "POWERON";
    case ESP_RST_SW: return "SW_RESET";
    case ESP_RST_PANIC: return "PANIC";
    case ESP_RST_INT_WDT: return "INT_WDT";
    case ESP_RST_TASK_WDT: return "TASK_WDT";
    case ESP_RST_WDT: return "HW_WDT";
    case ESP_RST_DEEPSLEEP: return "DEEPSLEEP";
    case ESP_RST_BROWNOUT: return "BROWNOUT";
    case ESP_RST_SDIO: return "SDIO";
    case ESP_RST_USB: return "USB";
    case ESP_RST_JTAG: return "JTAG";
    case ESP_RST_EFUSE: return "EFUSE";
    case ESP_RST_PWR_GLITCH: return "PWR_GLITCH";
    case ESP_RST_CPU_LOCKUP: return "CPU_LOCKUP";
    default: return "UNKNOWN";
  }
}
