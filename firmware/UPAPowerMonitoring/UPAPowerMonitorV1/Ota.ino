#include <HTTPClient.h>

static bool isSemanticVersion(const String &version) {
  int dots = 0;
  bool hasDigit = false;
  bool leadingZero = false;
  for (size_t index = 0; index < version.length(); index++) {
    const char character = version[index];
    if (character >= '0' && character <= '9') {
      if (!hasDigit && character == '0') leadingZero = true;
      if (leadingZero && hasDigit) return false;
      hasDigit = true;
      continue;
    }
    if (character == '.' && hasDigit && dots < 2) {
      dots++;
      hasDigit = false;
      leadingZero = false;
      continue;
    }
    return false;
  }
  return dots == 2 && hasDigit;
}

static bool hasOtaCapablePartition() {
  const esp_partition_t *running = esp_ota_get_running_partition();
  const esp_partition_t *partition = esp_ota_get_next_update_partition(running);
  return partition != nullptr
         && running != nullptr
         && partition->type == ESP_PARTITION_TYPE_APP
         && (partition->subtype == ESP_PARTITION_SUBTYPE_APP_OTA_0
             || partition->subtype == ESP_PARTITION_SUBTYPE_APP_OTA_1)
         && partition != running
         && partition->address != 0
         && partition->size > 0;
}

static bool persistOtaCommandState(bool retryPending) {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  bool saved = powerPrefs.putBool("otaCmdValid", false) > 0;
  if (saved) {
    saved = powerPrefs.putString("otaReq", otaRequestId) > 0
            && powerPrefs.putString("otaVer", otaVersion) > 0
            && powerPrefs.putString("otaPath", otaPath) > 0
            && powerPrefs.putBool("otaRetry", retryPending) > 0
            && powerPrefs.putUChar("otaRetryCount", otaRecoveryRetryCount) > 0
            && powerPrefs.putBool("otaCmdValid", true) > 0;
  }
  if (!saved) powerPrefs.putBool("otaCmdValid", false);
  powerPrefs.end();
  return saved;
}

static bool clearOtaRecoveryState() {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  bool saved = powerPrefs.putBool("otaCmdValid", false) > 0;
  if (saved) {
    saved = (!powerPrefs.isKey("otaVer") || powerPrefs.remove("otaVer"))
            && (!powerPrefs.isKey("otaPath") || powerPrefs.remove("otaPath"))
            && (!powerPrefs.isKey("otaRetry") || powerPrefs.remove("otaRetry"))
            && (!powerPrefs.isKey("otaRetryCount") || powerPrefs.remove("otaRetryCount"))
            && powerPrefs.putBool("otaCmdValid", true) > 0;
  }
  powerPrefs.end();
  if (saved) {
    otaRetryPending = false;
    otaRecoveryRetryCount = 0;
    otaVersion = "";
    otaPath = "";
    otaRetryNotBefore = 0;
  }
  return saved;
}

static bool persistOtaStatus() {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  const bool saved = powerPrefs.putString("otaState", otaPendingState) > 0
                     && powerPrefs.putInt("otaProgress", otaPendingProgress) > 0
                     && powerPrefs.putString("otaError", otaPendingError) > 0;
  powerPrefs.end();
  return saved;
}

static void clearPersistedOtaStatus() {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  powerPrefs.remove("otaState");
  powerPrefs.remove("otaProgress");
  powerPrefs.remove("otaError");
  powerPrefs.end();
}

static void otaStatusResult(AsyncResult &result) {
  const String prefix = String("powerOtaStatus-");
  if (!result.uid().startsWith(prefix) || result.uid().substring(prefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
  otaStatusInFlight = false;
  if (result.isError()) {
    Serial.printf("Firebase OTA status write error: %s\n", result.error().message().c_str());
    serviceOtaStatus();
    return;
  }
  otaStatusInFlight = false;
  const bool statusStillCurrent = otaPendingState == otaStatusSentState
                                  && otaPendingProgress == otaStatusSentProgress
                                  && otaPendingError == otaStatusSentError;
  if (statusStillCurrent) {
    clearPersistedOtaStatus();
    otaPendingState = "";
    otaPendingProgress = -1;
    otaPendingError = "";
  }
  if (statusStillCurrent && otaStatusSentState == "success") scheduleRestart(1000UL);
  serviceOtaStatus();
}

void serviceOtaStatus() {
  if (otaPendingState.isEmpty() || otaRequestId.isEmpty() || otaStatusInFlight || !canEnqueueRtdb()) return;
  JsonDocument status;
  status["requestId"] = otaRequestId;
  status["state"] = otaPendingState;
  status["appliedAt"] = epochMillis();
  status["otaState"] = otaPendingState;
  status["otaProgress"] = otaPendingProgress;
  if (otaPendingError.isEmpty()) {
    status["error"] = nullptr;
    status["otaError"] = nullptr;
  } else {
    status["error"] = otaPendingError;
    status["otaError"] = otaPendingError;
  }
  String payload;
  serializeJson(status, payload);
  otaStatusSentState = otaPendingState;
  otaStatusSentProgress = otaPendingProgress;
  otaStatusSentError = otaPendingError;
  otaStatusInFlight = true;
  Database.set<object_t>(firebaseClient, controlPath("controlStatus"), object_t(payload), otaStatusResult,
                         String("powerOtaStatus-") + firebaseSessionGeneration + "-" + otaStatusSentState);
}

static void writeOtaStatus(const char *state, int progress, const String &error) {
  if (otaRequestId.isEmpty()) return;
  otaPendingState = state;
  otaPendingProgress = progress;
  otaPendingError = error;
  if (!persistOtaStatus()) Serial.println("Could not persist OTA status; retrying from RAM");
  serviceOtaStatus();
}

void otaOnFirebaseSessionShutdown() {
  if (!otaInProgress) return;
  otaInProgress = false;
  otaRetryNotBefore = 0;
  const uint8_t nextRetryCount = otaRecoveryRetryCount + 1;
  const bool shouldRetry = nextRetryCount <= 1;
  const uint8_t previousRetryCount = otaRecoveryRetryCount;
  otaRetryPending = shouldRetry;
  otaRecoveryRetryCount = nextRetryCount;
  if (!persistOtaCommandState(shouldRetry)) {
    otaRetryPending = false;
    otaRecoveryRetryCount = previousRetryCount;
    Serial.printf("Could not persist OTA recovery state; automatic recovery disabled: %s\n", otaRequestId.c_str());
    writeOtaStatus("error", otaLastProgress < 0 ? 0 : otaLastProgress,
                   "Network interruption; recovery state could not be persisted");
    return;
  }
  if (!shouldRetry) {
    if (!clearOtaRecoveryState()) Serial.println("Could not clear OTA recovery state after recovery retry exhaustion");
    writeOtaStatus("error", otaLastProgress < 0 ? 0 : otaLastProgress,
                   "Network interruption during cloud OTA; recovery retry exhausted");
    return;
  }
  writeOtaStatus("error", otaLastProgress < 0 ? 0 : otaLastProgress, "Network interruption during cloud OTA");
}

static bool downloadCloudFirmware(String &error) {
  const String url = String(FIRMWARE_OTA_BASE_URL) + otaPath;
  WiFiClientSecure client;
  // Pilot transport only: production must replace this with CA validation.
  client.setInsecure();
  HTTPClient http;
  http.setTimeout(15000);
  http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  if (!http.begin(client, url)) {
    error = "Could not start firmware download";
    return false;
  }
  const int status = http.GET();
  if (status != HTTP_CODE_OK) {
    error = String("Firmware download failed: HTTP ") + status;
    http.end();
    return false;
  }
  const int contentLength = http.getSize();
  if (contentLength <= 0 || static_cast<size_t>(contentLength) > FIRMWARE_OTA_MAX_BYTES) {
    error = "Firmware download size invalid";
    http.end();
    return false;
  }
  if (!Update.begin(static_cast<size_t>(contentLength), U_FLASH)) {
    error = String("OTA begin failed: ") + Update.errorString();
    http.end();
    return false;
  }
  WiFiClient *stream = http.getStreamPtr();
  uint8_t buffer[1024];
  size_t written = 0;
  unsigned long lastYieldAt = millis();
  while (written < static_cast<size_t>(contentLength)) {
    if (!otaInProgress) {
      Update.abort();
      http.end();
      return false;
    }
    if (WiFi.status() != WL_CONNECTED) {
      Update.abort();
      error = "Network lost during firmware download";
      http.end();
      return false;
    }
    const size_t available = stream->available();
    if (available == 0) {
      if (!http.connected()) break;
      delay(10);
    } else {
      const size_t chunkSize = available < sizeof(buffer) ? available : sizeof(buffer);
      const size_t chunk = stream->readBytes(buffer, chunkSize);
      if (chunk == 0) break;
      if (Update.write(buffer, chunk) != chunk) {
        Update.abort();
        error = String("OTA write failed: ") + Update.errorString();
        http.end();
        return false;
      }
      written += chunk;
      const int progress = static_cast<int>((written * 100ULL) / static_cast<unsigned long>(contentLength));
      if (progress < 100 && progress >= otaLastProgress + 5) {
        otaLastProgress = progress;
        writeOtaStatus("downloading", progress, "");
      }
    }
    if (millis() - lastYieldAt >= 250UL) {
      lastYieldAt = millis();
      // Keep the RTDB session and OTA status writes alive while blocking on HTTP.
      firebaseApp.loop();
      serviceOtaStatus();
      delay(1);
    }
  }
  http.end();
  if (written != static_cast<size_t>(contentLength)) {
    Update.abort();
    error = "Firmware download incomplete";
    return false;
  }
  if (!Update.end(true)) {
    error = String("OTA finalize failed: ") + Update.errorString();
    return false;
  }
  return true;
}

static bool startCloudOta() {
  if (otaRequestId.isEmpty() || otaVersion.isEmpty() || otaPath.isEmpty() || !canEnqueueRtdb()) return false;
  if (!isSemanticVersion(otaVersion) || otaPath != String(FIRMWARE_OTA_PREFIX) + otaVersion + ".bin") {
    clearOtaRecoveryState();
    writeOtaStatus("error", 0, "Invalid OTA version or firmware path");
    return false;
  }
  if (!hasOtaCapablePartition()) {
    clearOtaRecoveryState();
    writeOtaStatus("error", 0, "No OTA-capable update partition; verify partition table before rollout");
    return false;
  }
  otaRetryNotBefore = 0;
  otaRetryPending = true;
  if (!persistOtaCommandState(true)) {
    Serial.printf("Could not persist OTA retry state: %s\n", otaRequestId.c_str());
    otaRetryPending = false;
    writeOtaStatus("error", 0, "OTA state could not be persisted");
    return false;
  }
  otaLastProgress = 0;
  otaInProgress = true;
  writeOtaStatus("queued", 0, "");
  String downloadError;
  if (!downloadCloudFirmware(downloadError)) {
    // A Firebase session shutdown already reported the interruption and owns recovery state.
    if (!otaInProgress) return true;
    otaInProgress = false;
    if (!clearOtaRecoveryState()) Serial.println("Could not clear OTA recovery state after OTA failure");
    writeOtaStatus("error", otaLastProgress < 0 ? 0 : otaLastProgress, downloadError);
    return true;
  }
  otaInProgress = false;
  otaLastProgress = 100;
  if (!clearOtaRecoveryState()) Serial.println("Could not clear OTA recovery state after OTA success");
  writeOtaStatus("success", 100, "");
  return true;
}

static void serviceOtaRetry() {
  if (!otaRetryPending || otaInProgress || (otaRetryNotBefore != 0 && static_cast<long>(millis() - otaRetryNotBefore) < 0) || !canEnqueueRtdb()) return;
  startCloudOta();
}

void processOtaCommand(const String &requestId, const String &version, const String &path) {
  if (requestId.isEmpty() || requestId == otaRequestId) return;
  if (otaInProgress) {
    writeControlStatus(requestId, "error", "Another OTA update is active");
    return;
  }
  const String expectedPath = String(FIRMWARE_OTA_PREFIX) + version + ".bin";
  const String previousRequestId = otaRequestId;
  const String previousVersion = otaVersion;
  const String previousPath = otaPath;
  const bool previousRetryPending = otaRetryPending;
  const uint8_t previousRetryCount = otaRecoveryRetryCount;
  otaRequestId = requestId;
  otaVersion = version;
  otaPath = path;
  otaRetryPending = false;
  otaRecoveryRetryCount = 0;
  if (!isSemanticVersion(version) || path != expectedPath) {
    if (!persistOtaCommandState(false)) {
      otaRequestId = previousRequestId;
      otaVersion = previousVersion;
      otaPath = previousPath;
      otaRetryPending = previousRetryPending;
      otaRecoveryRetryCount = previousRetryCount;
      return;
    }
    if (!clearOtaRecoveryState()) Serial.println("Could not clear invalid OTA recovery state");
    writeOtaStatus("error", 0, "Invalid OTA version or firmware path");
    return;
  }
  if (!hasOtaCapablePartition()) {
    if (!persistOtaCommandState(false)) {
      otaRequestId = previousRequestId;
      otaVersion = previousVersion;
      otaPath = previousPath;
      otaRetryPending = previousRetryPending;
      otaRecoveryRetryCount = previousRetryCount;
      return;
    }
    if (!clearOtaRecoveryState()) Serial.println("Could not clear unsupported OTA recovery state");
    writeOtaStatus("error", 0, "No OTA-capable update partition; verify partition table before rollout");
    return;
  }
  if (canEnqueueRtdb()) {
    if (!persistOtaCommandState(false)) {
      otaRequestId = previousRequestId;
      otaVersion = previousVersion;
      otaPath = previousPath;
      otaRetryPending = previousRetryPending;
      otaRecoveryRetryCount = previousRetryCount;
      Serial.printf("Could not persist OTA request: %s\n", requestId.c_str());
      writeControlStatus(requestId, "error", "OTA request could not be persisted");
      return;
    }
    startCloudOta();
    return;
  }
  otaRetryPending = true;
  otaRetryNotBefore = 0;
  if (!persistOtaCommandState(true)) {
    otaRequestId = previousRequestId;
    otaVersion = previousVersion;
    otaPath = previousPath;
    otaRetryPending = previousRetryPending;
    otaRecoveryRetryCount = previousRetryCount;
    Serial.printf("Could not persist OTA queued state: %s\n", requestId.c_str());
    writeControlStatus(requestId, "error", "OTA queued state could not be persisted");
    return;
  }
  writeOtaStatus("queued", 0, "");
}
