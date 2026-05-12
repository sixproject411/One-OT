#include <ArduinoJson.h>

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

bool isCurrentTimerConfigValid(String &error) {
  return isTimerConfigValid(trayHoldMs, warningThresholds[0], warningThresholds[1], warningThresholds[2], warningThresholds[3], warningThresholds[4], error);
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

void resetTimerConfigToDefaults() {
  configPrefs.begin("upa-config", false);
  configPrefs.clear();
  configPrefs.end();
  setDefaultTimerConfig();
}

void initConfig() {
  configPrefs.begin("upa-config", true);
  trayHoldMs = configPrefs.getULong("holdMs", DEFAULT_TRAY_HOLD_MS);
  warningThresholds[0] = configPrefs.getULong("warn1Ms", DEFAULT_WARN_THRESHOLD_1_MS);
  warningThresholds[1] = configPrefs.getULong("warn2Ms", DEFAULT_WARN_THRESHOLD_2_MS);
  warningThresholds[2] = configPrefs.getULong("warn3Ms", DEFAULT_WARN_THRESHOLD_3_MS);
  warningThresholds[3] = configPrefs.getULong("warn4Ms", DEFAULT_WARN_THRESHOLD_4_MS);
  warningThresholds[4] = configPrefs.getULong("warn5Ms", DEFAULT_WARN_THRESHOLD_5_MS);
  configPrefs.end();

  String error;
  if (!isCurrentTimerConfigValid(error)) {
    resetTimerConfigToDefaults();
  }
}

String buildConfigJson() {
  String json;
  json.reserve(256);

  json += "{\"trayHoldMs\":";
  json += trayHoldMs;
  json += ",\"warnThreshold1Ms\":";
  json += warningThresholds[0];
  json += ",\"warnThreshold2Ms\":";
  json += warningThresholds[1];
  json += ",\"warnThreshold3Ms\":";
  json += warningThresholds[2];
  json += ",\"warnThreshold4Ms\":";
  json += warningThresholds[3];
  json += ",\"warnThreshold5Ms\":";
  json += warningThresholds[4];
  json += "}";

  return json;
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
    default: return "UNKNOWN";
  }
}

void resetHistoryAddRecord(uint8_t reason, uint32_t uptimeSec) {
  Serial.printf("[RH] addRecord: boot=%lu uptime=%lu reason=%u\n", bootCount, uptimeSec, reason);
  JsonDocument doc;
  JsonArray records;

  File file = LittleFS.open(RESET_HISTORY_FILE, "r");
  if (file) {
    Serial.printf("[RH] file exists, size=%u\n", file.size());
    deserializeJson(doc, file);
    file.close();
  } else {
    Serial.println("[RH] file not found, starting fresh");
  }

  records = doc["r"].as<JsonArray>();
  if (records.isNull()) {
    records = doc["r"].to<JsonArray>();
  }

  while (records.size() >= RESET_HISTORY_MAX) {
    records.remove(0);
  }

  JsonObject rec = records.add();
  rec["b"] = bootCount;
  rec["u"] = uptimeSec;
  rec["rs"] = getResetReasonString(reason);

  Serial.printf("[RH] saving %u records\n", records.size());

  file = LittleFS.open(RESET_HISTORY_FILE, "w");
  if (file) {
    serializeJson(doc, file);
    file.close();
    Serial.println("[RH] write OK");
  } else {
    Serial.println("[RH] write FAILED");
  }
}

void resetHistoryGetJson(String &output) {
  File file = LittleFS.open(RESET_HISTORY_FILE, "r");
  if (file) {
    output = file.readString();
    Serial.printf("[RH] getJson: %u bytes\n", output.length());
    file.close();
  } else {
    output = "{\"r\":[]}";
    Serial.println("[RH] getJson: file not found");
  }
}
