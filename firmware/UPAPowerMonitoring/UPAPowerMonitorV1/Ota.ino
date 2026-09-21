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

static bool persistOtaRequestId(const String &requestId) {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  const bool saved = powerPrefs.putString("otaReq", requestId) > 0;
  powerPrefs.end();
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
  status["error"] = otaPendingError.isEmpty() ? nullptr : otaPendingError;
  status["otaState"] = otaPendingState;
  status["otaProgress"] = otaPendingProgress;
  status["otaError"] = otaPendingError.isEmpty() ? nullptr : otaPendingError;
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

static void otaResult(AsyncResult &result) {
  const String prefix = String("powerOta-");
  if (!result.uid().startsWith(prefix) || result.uid().substring(prefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
  if (result.isError()) {
    otaInProgress = false;
    writeOtaStatus("error", otaLastProgress < 0 ? 0 : otaLastProgress, result.error().message().c_str());
    return;
  }
  if (!result.downloadProgress()) return;
  const int progress = result.downloadInfo().progress;
  if (progress < 100 && progress >= otaLastProgress + 5) {
    otaLastProgress = progress;
    writeOtaStatus("downloading", progress, "");
  }
  if (result.downloadInfo().total == result.downloadInfo().downloaded) {
    otaInProgress = false;
    otaLastProgress = 100;
    writeOtaStatus("success", 100, "");
  }
}

void processOtaCommand(const String &requestId, const String &version, const String &path) {
  if (requestId.isEmpty() || requestId == otaRequestId) return;
  if (otaInProgress) {
    writeControlStatus(requestId, "error", "Another OTA update is active");
    return;
  }
  const String expectedPath = String(FIRMWARE_OTA_PREFIX) + version + ".bin";
  if (!isSemanticVersion(version) || path != expectedPath) {
    if (!persistOtaRequestId(requestId)) return;
    otaRequestId = requestId;
    writeOtaStatus("error", 0, "Invalid OTA version or firmware path");
    return;
  }
  if (!hasOtaCapablePartition()) {
    if (!persistOtaRequestId(requestId)) return;
    otaRequestId = requestId;
    writeOtaStatus("error", 0, "No OTA-capable update partition; verify partition table before rollout");
    return;
  }
  if (!canEnqueueRtdb()) return;
  if (!persistOtaRequestId(requestId)) {
    Serial.printf("Could not persist OTA request: %s\n", requestId.c_str());
    return;
  }
  otaRequestId = requestId;
  otaLastProgress = 0;
  otaInProgress = true;
  writeOtaStatus("queued", 0, "");
  FirmwareStorage.ota(firebaseClient, FirebaseStorage::Parent(FIREBASE_STORAGE_BUCKET, path), otaResult,
                      String("powerOta-") + firebaseSessionGeneration, U_FLASH);
}
