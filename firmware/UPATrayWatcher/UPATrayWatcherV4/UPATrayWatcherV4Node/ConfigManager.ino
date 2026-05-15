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
  configPrefs.begin("upa-config", false);
  configPrefs.clear();
  configPrefs.end();
  setDefaultTimerConfig();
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
  configPrefs.end();

  String error;
  if (!isTimerConfigValid(trayHoldMs, warningThresholds[0], warningThresholds[1], warningThresholds[2], warningThresholds[3], warningThresholds[4], error)) {
    resetTimerConfigToDefaults();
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


