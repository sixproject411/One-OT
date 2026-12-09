static bool isValidRuntimePowerConfig(const RuntimePowerConfig &config) {
  return (config.meterProfile == "PM5330" || config.meterProfile == "PM5500") && config.modbusSlaveId >= 1 && config.modbusSlaveId <= 247 && (config.baudRate == 9600 || config.baudRate == 19200 || config.baudRate == 38400) && (config.serialConfig == SERIAL_8N1 || config.serialConfig == SERIAL_8E1) && config.pollIntervalMs >= 5000 && config.pollIntervalMs <= 60000;
}

void loadRuntimePowerConfig() {
  RuntimePowerConfig defaults = {
    UPA_PM_PROFILE == UPA_PM_PROFILE_PM5330 ? "PM5330" : "PM5500",
    MODBUS_SLAVE_ID,
    MODBUS_BAUD,
    MODBUS_SERIAL_CONFIG,
    DEFAULT_POLL_INTERVAL_MS,
  };
  powerPrefs.begin(CONFIG_NAMESPACE, true);
  RuntimePowerConfig saved = {
    powerPrefs.getString("meter", defaults.meterProfile),
    powerPrefs.getUChar("mbSlave", defaults.modbusSlaveId),
    powerPrefs.getUInt("mbBaud", defaults.baudRate),
    serialConfigFromName(powerPrefs.getString("mbSerial", serialConfigName(defaults.serialConfig))),
    powerPrefs.getUInt("pollMs", defaults.pollIntervalMs),
  };
  lastControlRequestId = powerPrefs.getString("controlReq", "");
  pendingControlAckRequestId = powerPrefs.getString("controlAck", "");
  pendingControlAckState = powerPrefs.getString("controlAckState", "applied");
  pendingControlAckError = powerPrefs.getString("controlAckError", "");
  const bool otaCommandStateValid = !powerPrefs.isKey("otaCmdValid")
                                    || powerPrefs.getBool("otaCmdValid", false);
  otaRequestId = otaCommandStateValid ? powerPrefs.getString("otaReq", "") : "";
  otaVersion = otaCommandStateValid ? powerPrefs.getString("otaVer", "") : "";
  otaPath = otaCommandStateValid ? powerPrefs.getString("otaPath", "") : "";
  otaRetryPending = otaCommandStateValid && powerPrefs.getBool("otaRetry", false);
  otaRecoveryRetryCount = otaCommandStateValid ? powerPrefs.getUChar("otaRetryCount", 0) : 0;
  otaPendingState = powerPrefs.getString("otaState", "");
  otaPendingProgress = powerPrefs.getInt("otaProgress", -1);
  otaPendingError = powerPrefs.getString("otaError", "");
  powerPrefs.end();
  runtimePowerConfig = isValidRuntimePowerConfig(saved) ? saved : defaults;
}

#include <driver/gpio.h>
#include <driver/rtc_io.h>
#include <esp_rom_gpio.h>

void configureModbus() {
  modbusSerial.end();
  // arduino-esp32 3.3.x (ESP-IDF >= 5.4) omits PIN_FUNC_GPIO selection on RX
  // in _uartInternalSetPin(), leaving classic ESP32 RTC pins (GPIO32 RX / GPIO25 TX)
  // disconnected from the digital GPIO matrix unless explicitly deinitialized first.
  if (rtc_gpio_is_valid_gpio(static_cast<gpio_num_t>(RS485_RX_PIN))) {
    rtc_gpio_deinit(static_cast<gpio_num_t>(RS485_RX_PIN));
  }
  if (rtc_gpio_is_valid_gpio(static_cast<gpio_num_t>(RS485_TX_PIN))) {
    rtc_gpio_deinit(static_cast<gpio_num_t>(RS485_TX_PIN));
  }
  gpio_reset_pin(static_cast<gpio_num_t>(RS485_RX_PIN));
  gpio_reset_pin(static_cast<gpio_num_t>(RS485_TX_PIN));
  esp_rom_gpio_pad_select_gpio(static_cast<gpio_num_t>(RS485_RX_PIN));
  esp_rom_gpio_pad_select_gpio(static_cast<gpio_num_t>(RS485_TX_PIN));
  gpio_set_direction(static_cast<gpio_num_t>(RS485_RX_PIN), GPIO_MODE_INPUT);
  gpio_set_pull_mode(static_cast<gpio_num_t>(RS485_RX_PIN), GPIO_PULLUP_ONLY);
  modbusSerial.begin(runtimePowerConfig.baudRate, runtimePowerConfig.serialConfig, RS485_RX_PIN, RS485_TX_PIN);
  modbus.begin(runtimePowerConfig.modbusSlaveId, modbusSerial);
  syncSlaveSlotIds();
}

static String controlPath(const char *leaf) {
  return String("/projects/power-monitoring/devices/") + DEVICE_ID + "/" + leaf;
}

static unsigned long controlRequestStartedAt = 0;
static unsigned long controlStatusStartedAt = 0;
constexpr unsigned long CONTROL_INFLIGHT_TIMEOUT_MS = 30000UL;

static void writeControlStatus(const String &requestId, const char *state, const String &error) {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  bool saved = powerPrefs.putString("controlAck", requestId) > 0
               && powerPrefs.putString("controlAckState", state) > 0;
  if (saved) {
    if (error.isEmpty()) {
      powerPrefs.remove("controlAckError");
    } else {
      saved = powerPrefs.putString("controlAckError", error) > 0;
    }
  }
  powerPrefs.end();
  if (!saved) {
    Serial.printf("Could not persist runtime control acknowledgement: %s\n", requestId.c_str());
    return;
  }
  pendingControlAckRequestId = requestId;
  pendingControlAckState = state;
  pendingControlAckError = error;
}

static bool saveRuntimePowerConfig(const RuntimePowerConfig &config, const String &requestId) {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  const bool saved = powerPrefs.putString("meter", config.meterProfile) > 0 && powerPrefs.putUChar("mbSlave", config.modbusSlaveId) > 0 && powerPrefs.putUInt("mbBaud", config.baudRate) > 0 && powerPrefs.putString("mbSerial", serialConfigName(config.serialConfig)) > 0 && powerPrefs.putUInt("pollMs", config.pollIntervalMs) > 0 && powerPrefs.putString("controlAck", requestId) > 0 && powerPrefs.putString("controlAckState", "applied") > 0;
  powerPrefs.remove("controlAckError");
  powerPrefs.end();
  return saved;
}

static void controlStatusResult(AsyncResult &result) {
  controlStatusInFlight = false;
  const String expectedPrefix = String("powerControlStatus-");
  if (!result.uid().startsWith(expectedPrefix) || result.uid().substring(expectedPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
  if (result.isError()) {
    Serial.printf("Firebase control status write error: %s\n", result.error().message().c_str());
    return;
  }
  if (pendingControlAckRequestId.isEmpty()) return;

  powerPrefs.begin(CONFIG_NAMESPACE, false);
  const bool deduplicated = powerPrefs.putString("controlReq", pendingControlAckRequestId) > 0;
  if (deduplicated) {
    powerPrefs.remove("controlAck");
    powerPrefs.remove("controlAckState");
    powerPrefs.remove("controlAckError");
  }
  powerPrefs.end();
  if (!deduplicated) {
    Serial.printf("Could not persist runtime control deduplication: %s\n", pendingControlAckRequestId.c_str());
    return;
  }

  const bool isRemoteReboot = pendingControlAckState == "rebooting";
  const bool shouldRestart = pendingControlAckState == "applied" || isRemoteReboot;
  Serial.printf("Runtime control acknowledged: %s (%s)\n", pendingControlAckRequestId.c_str(), pendingControlAckState.c_str());
  lastControlRequestId = pendingControlAckRequestId;
  pendingControlAckRequestId = "";
  pendingControlAckState = "";
  pendingControlAckError = "";
  if (shouldRestart) {
    if (isRemoteReboot) diagnosticsNoteRestart("remote reboot");
    scheduleRestart(1000UL);
  }
}

static void servicePendingControlAck() {
  if (controlStatusInFlight && millis() - controlStatusStartedAt >= CONTROL_INFLIGHT_TIMEOUT_MS) {
    Serial.println("Firebase control status write timed out; resetting in-flight guard");
    controlStatusInFlight = false;
  }
  if (pendingControlAckRequestId.isEmpty() || controlStatusInFlight || !canEnqueueRtdb()) return;
  JsonDocument status;
  status["requestId"] = pendingControlAckRequestId;
  status["state"] = pendingControlAckState;
  status["appliedAt"] = epochMillis();
  if (pendingControlAckError.isEmpty()) {
    status["error"] = nullptr;
  } else {
    status["error"] = pendingControlAckError;
  }
  String payload;
  serializeJson(status, payload);
  controlStatusInFlight = true;
  controlStatusStartedAt = millis();
  Database.set<object_t>(firebaseClient, controlPath("controlStatus"), object_t(payload), controlStatusResult, String("powerControlStatus-") + firebaseSessionGeneration);
}

static void processControlResult(AsyncResult &result) {
  const String expectedPrefix = String("powerControl-");
  if (!result.uid().startsWith(expectedPrefix) || result.uid().substring(expectedPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
  if (!result.isResult()) return;
  if (result.isError()) {
    controlRequestInFlight = false;
    Serial.printf("Firebase control read error: %s\n", result.error().message().c_str());
    return;
  }
  if (!result.available()) return;
  controlRequestInFlight = false;

  JsonDocument doc;
  if (deserializeJson(doc, result.payload())) {
    Serial.println("Firebase control rejected: invalid JSON");
    return;
  }
  JsonObject source = doc.as<JsonObject>();
  const String requestId = source["requestId"] | "";
  if (requestId.isEmpty() || requestId == lastControlRequestId || requestId == otaRequestId) return;

  const bool hasOta = source["otaRequestId"].is<const char *>() || source["otaVersion"].is<const char *>() || source["otaPath"].is<const char *>();
  if (hasOta) {
    if (!source["otaRequestId"].is<const char *>() || !source["otaVersion"].is<const char *>() || !source["otaPath"].is<const char *>() || String(source["otaRequestId"] | "") != requestId) {
      const String previousRequestId = otaRequestId;
      const String previousVersion = otaVersion;
      const String previousPath = otaPath;
      const bool previousRetryPending = otaRetryPending;
      const uint8_t previousRetryCount = otaRecoveryRetryCount;
      otaRequestId = requestId;
      otaVersion = "";
      otaPath = "";
      otaRetryPending = false;
      otaRecoveryRetryCount = 0;
      if (!persistOtaCommandState(false)) {
        otaRequestId = previousRequestId;
        otaVersion = previousVersion;
        otaPath = previousPath;
        otaRetryPending = previousRetryPending;
        otaRecoveryRetryCount = previousRetryCount;
        return;
      }
      writeControlStatus(requestId, "error", "Invalid OTA control fields");
      return;
    }
    processOtaCommand(requestId, source["otaVersion"] | "", source["otaPath"] | "");
    return;
  }

  const bool hasReboot = source["rebootRequestId"].is<const char *>();
  if (hasReboot) {
    if (String(source["rebootRequestId"] | "") != requestId) {
      writeControlStatus(requestId, "error", "Invalid reboot control fields");
      return;
    }
    writeControlStatus(requestId, "rebooting", "");
    Serial.printf("Remote reboot accepted: %s; awaiting status acknowledgement\n", requestId.c_str());
    servicePendingControlAck();
    return;
  }

  if (!source["requestedAt"].is<uint64_t>() || !source["meterProfile"].is<const char *>() || !source["modbusSlaveId"].is<uint8_t>() || !source["baudRate"].is<uint32_t>() || !source["serialConfig"].is<const char *>() || !source["pollIntervalMs"].is<uint32_t>()) {
    writeControlStatus(requestId, "error", "Invalid runtime control fields");
    return;
  }

  const String meterProfile = source["meterProfile"] | "";
  const String serialName = source["serialConfig"] | "";
  RuntimePowerConfig requested = {
    meterProfile,
    source["modbusSlaveId"].as<uint8_t>(),
    source["baudRate"].as<uint32_t>(),
    serialConfigFromName(serialName),
    source["pollIntervalMs"].as<uint32_t>(),
  };
  const uint64_t requestedAt = source["requestedAt"].as<uint64_t>();
  if (requestedAt == 0 || !isValidRuntimePowerConfig(requested)) {
    writeControlStatus(requestId, "error", "Invalid runtime control fields");
    return;
  }
  if (!saveRuntimePowerConfig(requested, requestId)) {
    writeControlStatus(requestId, "error", "Could not persist runtime config");
    return;
  }
  pendingControlAckRequestId = requestId;
  pendingControlAckState = "applied";
  pendingControlAckError = "";
  Serial.printf("Runtime control accepted: %s; awaiting status acknowledgement\n", requestId.c_str());
  servicePendingControlAck();
}

void serviceRemoteControl() {
  servicePendingControlAck();
  if (!pendingControlAckRequestId.isEmpty()) return;
  if (controlRequestInFlight && millis() - controlRequestStartedAt >= CONTROL_INFLIGHT_TIMEOUT_MS) {
    Serial.println("Firebase control read timed out; resetting in-flight guard");
    controlRequestInFlight = false;
  }
  if (controlRequestInFlight || !canEnqueueRtdb() || static_cast<long>(millis() - nextControlPollAt) < 0) return;
  nextControlPollAt = millis() + CONTROL_POLL_INTERVAL_MS;
  controlRequestInFlight = true;
  controlRequestStartedAt = millis();
  Database.get(firebaseClient, controlPath("control"), processControlResult, false, String("powerControl-") + firebaseSessionGeneration);
}
